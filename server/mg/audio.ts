/**
 * Audio-only transcription for motion graphics.
 *
 * The video never leaves the server: ffmpeg pulls out a small mono Opus track (audio.ogg), and only
 * that file is uploaded, to Groq, or to Deepgram when Groq keeps rate-limiting. Every upload goes
 * through `uploadAudio`, which refuses any file with a video stream.
 */
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { MG_CONFIG } from './config.ts';
import { MgError, probe, run } from './proc.ts';

export interface Word { word: string; start: number; end: number }
export interface Segment { text: string; start: number; end: number }
export interface AudioTranscript {
  language: string;
  duration: number;
  segments: Segment[];
  words: Word[];
  /** Which service did each piece, in order. */
  providers: ('groq' | 'deepgram')[];
  /** Seconds of audio sent to each service, for the cost log. */
  audioSeconds: { groq: number; deepgram: number };
}

export interface TranscribeDeps {
  fetch?: typeof fetch;
  groqKey?: string;
  deepgramKey?: string;
  maxBytes?: number;
  chunkSeconds?: number;
  sleep?: (ms: number) => Promise<void>;
  retries?: number;
}

const GROQ = 'https://api.groq.com/openai/v1/audio/transcriptions';
const DEEPGRAM = 'https://api.deepgram.com/v1/listen';

/** ffmpeg -i input -vn -ac 1 -ar 16000 -c:a libopus -b:a 24k audio.ogg */
export async function extractAudio(video: string, dir: string): Promise<string> {
  const out = join(dir, 'audio.ogg');
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', video, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'libopus', '-b:a', '24k', out]).done
    .catch((e) => {
      if (e instanceof MgError && e.code === 'no-ffmpeg') throw e;
      throw new MgError('This video has no sound to transcribe, or ffmpeg couldn’t read it.', 422, 'no-audio');
    });
  return out;
}

/** Splits audio into pieces of `seconds` (ffmpeg -f segment) and gives each piece's start time. */
export async function splitAudio(audio: string, dir: string, seconds: number) {
  const list = join(dir, 'chunks.csv');
  await run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', audio, '-f', 'segment', '-segment_time', String(seconds),
    '-reset_timestamps', '1', '-segment_list', list, '-segment_list_type', 'csv', '-c', 'copy', join(dir, 'chunk%03d.ogg')]).done;
  // Each line: file name, start, end (seconds in the whole audio).
  const starts = new Map((await readFile(list, 'utf8')).trim().split(/\r?\n/).map((l) => {
    const [name, start] = l.split(',');
    return [name, Number(start)] as const;
  }));
  const files = (await readdir(dir)).filter((f) => /^chunk\d+\.ogg$/.test(f)).sort();
  return files.map((f) => ({ file: join(dir, f), offset: starts.get(f) ?? 0 }));
}

/** Transcribes the speech in a video. Temp audio is deleted before this returns. */
export async function transcribeVideoAudio(
  video: string,
  opts: { language?: string; workDir: string; onStage?: (stage: 'extracting' | 'transcribing', progress?: number) => void },
  deps: TranscribeDeps = {},
): Promise<AudioTranscript> {
  const dir = await mkdtemp(join(opts.workDir, 'audio-'));
  const stage = opts.onStage ?? (() => {});
  try {
    stage('extracting');
    const audio = await extractAudio(video, dir);
    const size = (await stat(audio)).size;
    const pieces = size > (deps.maxBytes ?? MG_CONFIG.maxAudioBytes)
      ? await splitAudio(audio, dir, deps.chunkSeconds ?? MG_CONFIG.audioChunkSeconds)
      : [{ file: audio, offset: 0 }];

    const result: AudioTranscript = { language: '', duration: 0, segments: [], words: [], providers: [], audioSeconds: { groq: 0, deepgram: 0 } };
    stage('transcribing', 0);
    for (const [i, piece] of pieces.entries()) {
      const seconds = (await probe(piece.file)).duration;
      const part = await transcribePiece(piece.file, opts.language, deps);
      const shift = <T extends { start: number; end: number }>(x: T) => ({ ...x, start: x.start + piece.offset, end: x.end + piece.offset });
      result.segments.push(...part.segments.map(shift));
      result.words.push(...part.words.map(shift));
      result.language ||= part.language;
      result.providers.push(part.provider);
      result.audioSeconds[part.provider] += seconds;
      result.duration = Math.max(result.duration, piece.offset + seconds);
      stage('transcribing', (i + 1) / pieces.length);
    }
    return result;
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Groq first, retried with backoff on 429; then Deepgram with the same audio file. */
async function transcribePiece(file: string, language: string | undefined, deps: TranscribeDeps) {
  const groqKey = deps.groqKey ?? process.env.GROQ_API_KEY;
  const deepgramKey = deps.deepgramKey ?? process.env.DEEPGRAM_API_KEY;
  const sleep = deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const retries = deps.retries ?? 3;
  const lang = language && language !== 'auto' ? language : undefined;
  let lastError: unknown = new MgError('No transcription service is set up: add GROQ_API_KEY or DEEPGRAM_API_KEY.', 500, 'no-key');

  if (groqKey) {
    for (let attempt = 0; ; attempt++) {
      const res = await uploadAudio(file, deps, (body) => {
        const form = new FormData();
        form.append('file', body, 'audio.ogg');
        form.append('model', MG_CONFIG.groqModel);
        form.append('response_format', 'verbose_json');
        form.append('timestamp_granularities[]', 'segment');
        form.append('timestamp_granularities[]', 'word');
        form.append('temperature', '0');
        if (lang) form.append('language', lang);
        return { url: GROQ, init: { method: 'POST', headers: { Authorization: `Bearer ${groqKey}` }, body: form } };
      });
      if (res.ok) return { ...fromGroq(await res.json()), provider: 'groq' as const };
      const text = await res.text();
      lastError = new MgError(`Groq couldn’t transcribe this (${res.status}): ${text.slice(0, 300)}`, 502, res.status === 429 ? 'rate-limit' : 'groq');
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= retries) break;
      const after = Number(res.headers.get('retry-after')) * 1000 || 0;
      await sleep(Math.min(30_000, Math.max(after, 1000 * 2 ** attempt)));
    }
  }

  if (deepgramKey) {
    const params = new URLSearchParams({ model: MG_CONFIG.deepgramModel, smart_format: 'true', punctuate: 'true', utterances: 'true' });
    if (lang) params.set('language', lang);
    else params.set('detect_language', 'true');
    const res = await uploadAudio(file, deps, (body) => ({
      url: `${DEEPGRAM}?${params}`,
      init: { method: 'POST', headers: { Authorization: `Token ${deepgramKey}`, 'Content-Type': 'audio/ogg' }, body },
    }));
    if (res.ok) return { ...fromDeepgram(await res.json()), provider: 'deepgram' as const };
    lastError = new MgError(`Deepgram couldn’t transcribe this (${res.status}): ${(await res.text()).slice(0, 300)}`, 502, 'deepgram');
  }
  throw lastError;
}

/**
 * The only way audio leaves the server. Refuses anything that isn't an audio-only .ogg file,
 * so a video can never be uploaded by mistake.
 */
async function uploadAudio(file: string, deps: TranscribeDeps, build: (body: Blob) => { url: string; init: RequestInit }) {
  const info = await probe(file);
  if (!file.endsWith('.ogg') || info.hasVideo || !info.hasAudio) throw new MgError('Refusing to upload a file that isn’t audio-only.', 500, 'not-audio');
  const body = new Blob([await readFile(file)], { type: 'audio/ogg' });
  const { url, init } = build(body);
  return (deps.fetch ?? fetch)(url, init);
}

interface GroqJson {
  language?: string;
  segments?: { text?: string; start: number; end: number }[];
  words?: { word?: string; start: number; end: number }[];
}
function fromGroq(r: GroqJson) {
  return {
    language: r.language ?? '',
    segments: (r.segments ?? []).map((s) => ({ text: (s.text ?? '').trim(), start: s.start, end: s.end })).filter((s) => s.text && s.end > s.start),
    words: (r.words ?? []).map((w) => ({ word: (w.word ?? '').trim(), start: w.start, end: w.end })).filter((w) => w.word),
  };
}

interface DeepgramJson {
  results?: {
    channels?: { detected_language?: string; alternatives?: { words?: { word: string; punctuated_word?: string; start: number; end: number }[] }[] }[];
    utterances?: { transcript: string; start: number; end: number }[];
  };
}
function fromDeepgram(r: DeepgramJson) {
  const channel = r.results?.channels?.[0];
  const words = (channel?.alternatives?.[0]?.words ?? []).map((w) => ({ word: w.punctuated_word ?? w.word, start: w.start, end: w.end }));
  let segments = (r.results?.utterances ?? []).map((u) => ({ text: u.transcript.trim(), start: u.start, end: u.end })).filter((s) => s.text);
  if (!segments.length) segments = groupWords(words);
  return { language: channel?.detected_language ?? '', segments, words };
}

/** Sentences from words: break at end punctuation or after ~12 words. */
function groupWords(words: Word[]): Segment[] {
  const out: Segment[] = [];
  let cur: Word[] = [];
  for (const w of words) {
    cur.push(w);
    if (/[.!?।]$/.test(w.word) || cur.length >= 12) {
      out.push({ text: cur.map((x) => x.word).join(' '), start: cur[0].start, end: cur.at(-1)!.end });
      cur = [];
    }
  }
  if (cur.length) out.push({ text: cur.map((x) => x.word).join(' '), start: cur[0].start, end: cur.at(-1)!.end });
  return out;
}
