/**
 * Speech to text with Groq's hosted Whisper. Server side only: it needs GROQ_API_KEY and ffmpeg.
 *
 *   const t = await transcribeVideo('clip.mp4', { language: 'hi' });
 *   t.words // [{ word, start, end }, ...]
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { splitTimedText } from '../src/lib/captionTiming.ts';
import type { Transcript, TranscriptSegment, TranscriptWord } from '../src/types';

export const MODELS = ['whisper-large-v3-turbo', 'whisper-large-v3'] as const;
export type WhisperModel = (typeof MODELS)[number];

export interface TranscribeOptions {
  /** An ISO-639-1 code such as "hi" or "en", or "auto" (the default) to let Whisper detect it. */
  language?: string;
  /** Turbo is faster; large-v3 is better on Hindi-heavy audio. Defaults to GROQ_WHISPER_MODEL, then turbo. */
  model?: WhisperModel;
  /** Spelling hints: brand names, Hinglish words. Whisper copies the style of this text. */
  prompt?: string;
  /** Defaults to process.env.GROQ_API_KEY. */
  apiKey?: string;
  /** Where finished transcripts are kept. Defaults to .cache/transcripts. */
  cacheDir?: string;
  signal?: AbortSignal;
  onStage?: (stage: Stage, progress?: number) => void;
}
export type Stage = 'extracting' | 'transcribing';

/** A failure with a message fit to show the user. */
export class TranscribeError extends Error {
  readonly status: number;
  readonly code: 'no-key' | 'no-ffmpeg' | 'no-audio' | 'rate-limit' | 'daily-limit' | 'groq' | 'failed';
  constructor(message: string, status = 500, code: TranscribeError['code'] = 'failed') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const ENDPOINT = 'https://api.groq.com/openai/v1/audio/transcriptions';
/** Just under the free tier's 25 MB a request. */
const MAX_BYTES = 24 * 1024 * 1024;
/** Long audio is sent in pieces this long, overlapping by `OVERLAP` so no word is cut in half. */
const CHUNK = 600;
const OVERLAP = 1.5;
/** Bump to stop using transcripts cached by an older, worse way of transcribing. */
const VERSION = 3;

/** Transcribes the speech in a video or audio file, word by word. */
export async function transcribeVideo(videoPath: string, options: TranscribeOptions = {}): Promise<Transcript> {
  const apiKey = options.apiKey ?? process.env.GROQ_API_KEY;
  if (!apiKey) throw new TranscribeError('Transcription isn’t set up: GROQ_API_KEY is missing on the server.', 500, 'no-key');
  const model = options.model ?? pickModel(process.env.GROQ_WHISPER_MODEL);
  const language = options.language && options.language !== 'auto' ? options.language : undefined;
  const stage = options.onStage ?? (() => {});

  const dir = await mkdtemp(join(tmpdir(), 'reelthetic-'));
  try {
    // Only a small mono mp3 is ever uploaded, never the video.
    stage('extracting');
    const audio = join(dir, 'audio.mp3');
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', videoPath, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '32k', audio]).catch((e) => {
      if (e instanceof TranscribeError && e.code === 'no-ffmpeg') throw e;
      throw new TranscribeError('This file has no sound to transcribe, or ffmpeg couldn’t read it.', 422, 'no-audio');
    });
    const bytes = await readFile(audio);

    // The same audio, asked the same way, is only ever sent once.
    const cacheDir = options.cacheDir ?? join(process.cwd(), '.cache', 'transcripts');
    const key = createHash('sha256').update(bytes).update(`\0${model}\0${language ?? ''}\0${options.prompt ?? ''}\0${VERSION}`).digest('hex');
    const cached = await readFile(join(cacheDir, `${key}.json`), 'utf8').then(JSON.parse).catch(() => null);
    if (cached) return cached as Transcript;

    stage('transcribing', 0);
    const ask = { apiKey, model, language, prompt: options.prompt, signal: options.signal };
    let result: Transcript;
    if (bytes.length <= MAX_BYTES) {
      result = await requestTranscript(new Blob([bytes], { type: 'audio/mpeg' }), ask);
    } else {
      const total = Number(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio]));
      const parts = chunkPlan(total);
      const done: { offset: number; result: Transcript }[] = [];
      for (const [i, p] of parts.entries()) {
        const file = join(dir, `chunk${i}.mp3`);
        await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(p.start), '-t', String(p.end - p.start), '-i', audio, '-c', 'copy', file]);
        done.push({ offset: p.start, result: await requestTranscript(new Blob([await readFile(file)], { type: 'audio/mpeg' }), ask) });
        stage('transcribing', (i + 1) / parts.length);
      }
      result = mergeChunks(done, parts);
    }

    // Whisper sometimes skips whole stretches of speech, most of all outside English: it writes a
    // few words, then jumps to the end of its 30 s window. Those stretches are asked again alone.
    result = await fillHoles(result, audio, dir, ask, (p) => stage('transcribing', p));

    if (result.words.length && !result.incomplete) {
      try {
        await mkdir(cacheDir, { recursive: true });
        await writeFile(join(cacheDir, `${key}.json`), JSON.stringify(result));
      } catch {
        console.warn('Could not cache the transcript.');
      }
    }
    return result;
  } finally {
    // Temp files go whether it worked or not.
    await rm(dir, { recursive: true, force: true });
  }
}

/** A word held longer than this is Whisper stretching it over speech it skipped. */
const LONGEST_WORD = 1.2;
/** Speech with no words for this long is a hole worth asking about again. */
const HOLE = 1.5;
/** Holes are asked about in pieces no longer than this, which Whisper doesn't skip through. */
const PIECE = 15;

/**
 * Stretches where someone is heard but no word was written: the gaps between words (each word
 * counted at most `LONGEST_WORD` long), less the silences, cut into pieces of at most `PIECE` s.
 */
export function findHoles(words: { start: number; end: number }[], duration: number, silences: { start: number; end: number }[]) {
  const gaps: { start: number; end: number }[] = [];
  let at = 0;
  for (const w of words) {
    if (w.start - at >= HOLE) gaps.push({ start: at, end: w.start });
    at = Math.max(at, Math.min(w.end, w.start + LONGEST_WORD));
  }
  if (duration - at >= HOLE) gaps.push({ start: at, end: duration });
  const heard = (g: { start: number; end: number }) =>
    g.end - g.start - silences.reduce((n, q) => n + Math.max(0, Math.min(q.end, g.end) - Math.max(q.start, g.start)), 0);
  const holes: { start: number; end: number }[] = [];
  for (const g of gaps) {
    // Silence at either end of a gap isn't asked about.
    let { start, end } = g;
    for (const q of silences) {
      if (q.start <= start && q.end > start) start = Math.min(end, q.end);
      if (q.start < end && q.end >= end) end = Math.max(start, q.start);
    }
    if (end - start < 0.5 || heard({ start, end }) < 0.6) continue;
    const n = Math.ceil((end - start) / PIECE);
    for (let i = 0; i < n; i++) holes.push({ start: start + ((end - start) * i) / n, end: start + ((end - start) * (i + 1)) / n });
  }
  return holes;
}

/** Quiet stretches of at least 0.4 s in an audio file, found by ffmpeg. */
async function findSilences(audio: string) {
  const log = await run('ffmpeg', ['-hide_banner', '-nostats', '-i', audio, '-af', 'silencedetect=noise=-35dB:d=0.4', '-f', 'null', '-'], true);
  const out: { start: number; end: number }[] = [];
  for (const m of log.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    if (m[1] === 'start') out.push({ start: Math.max(0, Number(m[2])), end: Infinity });
    else if (out.length) out[out.length - 1].end = Number(m[2]);
  }
  return out;
}

/** Asks again about the speech Whisper skipped, a short piece at a time, and puts the words in place. */
async function fillHoles(t: Transcript, audio: string, dir: string, ask: Ask, progress: (p: number) => void): Promise<Transcript> {
  const duration = t.duration || Number(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', audio]));
  // Only look for silences when there's a gap at all: most transcripts have none.
  if (!findHoles(t.words, duration, []).length) return t;
  const holes = findHoles(t.words, duration, await findSilences(audio));
  if (!holes.length) return t;
  const words = [...t.words];
  const segments = [...t.segments];
  for (const [i, h] of holes.entries()) {
    const from = Math.max(0, h.start - 0.3);
    const file = join(dir, `hole${i}.mp3`);
    await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-ss', String(from), '-t', String(h.end + 0.3 - from), '-i', audio, '-ac', '1', '-ar', '16000', '-b:a', '32k', file]);
    // What was said just before keeps the same spelling and script; a set prompt always wins.
    const before = words.filter((w) => w.end <= h.start).slice(-40).map((w) => w.word).join(' ');
    let got: Transcript;
    try {
      got = await requestTranscript(new Blob([await readFile(file)], { type: 'audio/mpeg' }), { ...ask, prompt: ask.prompt ?? (before || undefined) });
    } catch (error) {
      // A failed optional retry should not discard a usable transcript.
      if (!words.length || !(error instanceof TranscribeError)) throw error;
      return { ...t, words: words.sort((a, b) => a.start - b.start), segments, incomplete: true };
    }
    const fresh = got.words.map((w) => ({ ...w, start: w.start + from, end: w.end + from })).filter((w) => w.start >= h.start - 0.15 && w.start < h.end)
      // A word heard again at the edge of a piece is kept once.
      .filter((w) => !words.some((o) => clean(o.word) === clean(w.word) && Math.abs(o.start - w.start) < 0.4));
    if (fresh.length) {
      // A word stretched over the hole now ends where the new words begin.
      for (const [k, w] of words.entries()) if (w.start < h.start && w.end > fresh[0].start) words[k] = { ...w, end: Math.max(w.start + 0.05, Math.min(w.end, w.start + LONGEST_WORD, fresh[0].start)) };
      words.push(...fresh);
      segments.push(...got.segments.map((q) => ({ ...q, start: Math.max(h.start, q.start + from), end: Math.min(h.end, q.end + from) })).filter((q) => q.text && q.end > q.start));
    }
    progress((i + 1) / holes.length);
  }
  words.sort((a, b) => a.start - b.start);
  segments.sort((a, b) => a.start - b.start);
  return { ...t, words, segments, text: words.map((w) => w.word).join(' '), duration };
}

const pickModel = (name?: string): WhisperModel => (MODELS as readonly string[]).includes(name ?? '') ? (name as WhisperModel) : 'whisper-large-v3-turbo';

/** Where each piece of long audio starts and ends, and the point where one hands over to the next. */
export function chunkPlan(total: number) {
  const parts: { start: number; end: number; from: number; to: number }[] = [];
  for (let at = 0; at < total; at += CHUNK) {
    parts.push({
      start: Math.max(0, at - OVERLAP),
      end: Math.min(total, at + CHUNK),
      // Words starting in the middle of an overlap belong to the later piece.
      from: at === 0 ? -Infinity : at - OVERLAP / 2,
      to: at + CHUNK >= total ? Infinity : at + CHUNK - OVERLAP / 2,
    });
  }
  return parts;
}

/** Joins transcripts of overlapping pieces: times moved to the whole file's, each word kept once. */
export function mergeChunks(done: { offset: number; result: Transcript }[], parts: { from: number; to: number }[]): Transcript {
  const words: TranscriptWord[] = [];
  const segments: TranscriptSegment[] = [];
  done.forEach(({ offset, result }, i) => {
    const mine = <T extends { start: number; end: number }>(x: T) => ({ ...x, start: x.start + offset, end: x.end + offset });
    const inside = (x: { start: number }) => x.start >= parts[i].from && x.start < parts[i].to;
    const previous = words.at(-1);
    for (const w of result.words.map(mine).filter(inside)) {
      // The same word heard at the end of one piece and the start of the next.
      if (previous && words.at(-1) === previous && clean(previous.word) === clean(w.word) && Math.abs(previous.start - w.start) < 0.4) continue;
      words.push(w);
    }
    segments.push(...result.segments.map(mine).filter(inside));
  });
  const last = done[done.length - 1];
  return {
    text: words.map((w) => w.word).join(' '),
    words,
    segments,
    language: done[0]?.result.language ?? '',
    duration: last ? last.offset + last.result.duration : 0,
  };
}
const clean = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

// ---- Groq, within the free tier's limits ----

/** About 15 requests a minute go out, under the free tier's 20. */
const PER_MINUTE = 15;
const sent: number[] = [];
let line: Promise<unknown> = Promise.resolve();

/** Waits its turn so no more than `PER_MINUTE` requests leave in any minute. */
function slot(): Promise<void> {
  const turn = line.then(async () => {
    for (;;) {
      const now = Date.now();
      while (sent.length && now - sent[0] >= 60_000) sent.shift();
      if (sent.length < PER_MINUTE) {
        sent.push(now);
        return;
      }
      await sleep(60_000 - (now - sent[0]) + 50);
    }
  });
  line = turn.catch(() => {});
  return turn;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const RETRIES = 4;

interface Ask {
  signal?: AbortSignal;
  apiKey: string;
  model: WhisperModel;
  language?: string;
  prompt?: string;
}

/** One request to Groq, retried with backoff when it's busy or rate-limited. */
async function requestTranscript(audio: Blob, { apiKey, model, language, prompt, signal }: Ask): Promise<Transcript> {
  for (let attempt = 0; ; attempt++) {
    const form = new FormData();
    form.append('file', audio, audio instanceof File && audio.name ? audio.name : 'audio.mp3');
    form.append('model', model);
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'word');
    form.append('timestamp_granularities[]', 'segment');
    form.append('temperature', '0');
    if (language) form.append('language', language);
    if (prompt) form.append('prompt', prompt.slice(0, 800));

    signal?.throwIfAborted();
    await slot();
    signal?.throwIfAborted();
    let res: Response;
    try {
      res = await fetch(ENDPOINT, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal });
    } catch {
      signal?.throwIfAborted();
      if (attempt >= RETRIES) throw new TranscribeError('Couldn’t reach Groq. Check the internet connection and try again.', 502, 'groq');
      await sleep(backoff(attempt));
      continue;
    }
    if (res.ok) return fromGroq(await res.json());

    const body = await res.text();
    const message = (() => {
      try {
        return String(JSON.parse(body).error?.message ?? body);
      } catch {
        return body;
      }
    })();
    if (res.status === 401) throw new TranscribeError('Groq rejected the API key. Check GROQ_API_KEY.', 500, 'no-key');
    if (res.status === 413) throw new TranscribeError('The audio is too large for one request.', 413, 'groq');
    if (res.status === 429) {
      // A daily limit won't clear by retrying in a few seconds.
      if (/per day|\(RPD\)|\(ASPD\)|daily/i.test(message))
        throw new TranscribeError('Today’s free transcription limit on Groq is used up. Try again tomorrow, or use a paid Groq plan.', 429, 'daily-limit');
      const wait = Math.max(Number(res.headers.get('retry-after')) * 1000 || 0, backoff(attempt));
      if (attempt >= RETRIES || wait > 120_000) {
        const minutes = Math.max(1, Math.ceil(wait / 60_000));
        throw new TranscribeError(`Groq is rate-limiting transcription right now. Try again in about ${minutes} minute${minutes > 1 ? 's' : ''}.`, 429, 'rate-limit');
      }
      await sleep(wait);
      continue;
    }
    if (res.status >= 500 && attempt < RETRIES) {
      await sleep(backoff(attempt));
      continue;
    }
    throw new TranscribeError(`Groq couldn’t transcribe this: ${message}`, 502, 'groq');
  }
}

/**
 * Transcribes audio that is already small and extracted (no ffmpeg needed): one Groq request, with the
 * same retries and rate limiting as videos. Used for audio sent by Claude's code sandbox.
 */
export function transcribeAudio(audio: Blob, options: Pick<TranscribeOptions, 'language' | 'prompt' | 'model' | 'signal'> = {}) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new TranscribeError('Transcription isn’t set up: GROQ_API_KEY is missing on the server.', 500, 'no-key');
  const language = options.language && options.language !== 'auto' ? options.language : undefined;
  return requestTranscript(audio, { apiKey, model: options.model ?? pickModel(process.env.GROQ_WHISPER_MODEL), language, prompt: options.prompt, signal: options.signal });
}

/** 1 s, 2 s, 4 s, 8 s, with a little jitter so retries don't line up. */
const backoff = (attempt: number) => 1000 * 2 ** attempt + Math.random() * 250;

interface GroqResponse {
  text?: string;
  language?: string;
  duration?: number;
  words?: { word: string; start: number; end: number }[];
  segments?: { text: string; start: number; end: number }[];
}

export function fromGroq(r: GroqResponse): Transcript {
  const timed = (w: { start: number; end: number }) => Number.isFinite(w.start) && Number.isFinite(w.end) && w.end >= w.start && w.end >= 0;
  const segments = (r.segments ?? []).filter(timed)
    .map((s) => ({ text: s.text?.trim(), start: Math.max(0, s.start), end: s.end }))
    .filter((s) => s.text && s.end > s.start);
  const words = (r.words ?? []).filter(timed)
    .map((w) => ({ word: w.word?.trim(), start: Math.max(0, w.start), end: w.end }))
    .filter((w) => w.word).sort((a, b) => a.start - b.start);
  // Some responses include timed segments but no word timestamps for part or all of the file.
  const recovered = segments.filter((s) => !words.some((w) => w.start >= s.start && w.start < s.end))
    .flatMap(splitTimedText).map(({ text, start, end }) => ({ word: text, start, end }));
  words.push(...recovered);
  words.sort((a, b) => a.start - b.start);
  return {
    text: r.text?.trim() || words.map((w) => w.word).join(' '),
    words, segments, language: r.language ?? '', duration: r.duration ?? 0,
  };
}

/** Runs a command, giving back what it printed (with `log`, what it printed to stderr). */
function run(cmd: string, args: string[], log = false): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.on('error', (e: NodeJS.ErrnoException) =>
      reject(e.code === 'ENOENT' ? new TranscribeError(`${cmd} isn’t installed on the server. Install ffmpeg and try again.`, 500, 'no-ffmpeg') : e),
    );
    p.on('close', (code) => (code === 0 ? resolve((log ? err : out).trim()) : (console.error(`[transcribe] ${cmd} failed:`, err.trim().slice(-300)), reject(new TranscribeError('The sound in this file couldn’t be read.', 500)))));
  });
}
