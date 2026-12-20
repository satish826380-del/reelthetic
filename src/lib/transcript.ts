import { useEffect, useState } from 'react';
import { romanize } from './romanize';
import { NoSound, OVERLAP, speechAudio } from './speechAudio';
import type { Transcript, TranscriptWord } from '../types';

/** Whisper's language codes for the names in the language menu. */
const CODES: Record<string, string> = {
  english: 'en', hindi: 'hi', tamil: 'ta', telugu: 'te', kannada: 'kn', malayalam: 'ml', marathi: 'mr', bengali: 'bn', gujarati: 'gu',
  punjabi: 'pa', urdu: 'ur', spanish: 'es', portuguese: 'pt', french: 'fr', german: 'de', italian: 'it', arabic: 'ar', indonesian: 'id',
  turkish: 'tr', russian: 'ru',
};

/**
 * Whisper copies the writing of its prompt, so a line of romanised Hindi gets Hinglish back in
 * English letters, rather than Devanagari or a translation.
 */
const HINGLISH_PROMPT = 'Doston, aaj main aapko bataunga ki aap apne mobile mein kya kar sakte hain. Yeh bahut zaroori hai, toh video end tak dekhna.';

export interface Ask {
  /** A name from the language menu, "auto" or "hinglish". */
  language: string;
  accuracy: 'fast' | 'better';
  /** Spelling hints for Whisper (names, brands). */
  prompt?: string;
}

/** A failure the server explained, in words fit for the user. */
export class TranscriptError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

export type TranscriptStage = 'extracting' | 'uploading' | 'transcribing';

export async function hasSpeechServer() {
  try {
    // The first request in development waits for the route to compile, so give it time.
    return (await fetch('/api/transcribe', { cache: 'no-store', signal: AbortSignal.timeout(30000) })).status === 204;
  } catch {
    return false;
  }
}

/** True once the transcription server is known to be there, false if it isn't, null while asking. */
export function useSpeechServer() {
  const [there, setThere] = useState<boolean | null>(null);
  useEffect(() => void hasSpeechServer().then(setThere), []);
  return there;
}

/** What the user is told about where their sound goes. */
export function privacyNote(server: boolean | null) {
  if (server === null) return 'Checking transcription availability…';
  if (server) return 'Only the sound is taken out of your video and sent for transcription (Groq Whisper). The video stays on your device.';
  return 'Transcription isn’t available right now: the server has no Groq key or can’t be reached.';
}

/**
 * Transcribes one video or audio file: its sound is taken out here in the browser, sent to
 * /api/transcribe (Groq's Whisper on the server) in parts small enough for any host, and put back together.
 */
export async function requestTranscript(file: Blob, ask: Ask, onStage: (stage: TranscriptStage, progress: number | null) => void, signal: AbortSignal): Promise<Transcript> {
  onStage('extracting', 0);
  let parts;
  try {
    parts = await speechAudio(file, signal, (p) => onStage('extracting', p));
  } catch (e) {
    signal.throwIfAborted();
    if (e instanceof NoSound) throw new TranscriptError(e.message, 'no-audio');
    // A format the browser can't read: small files can still go as they are.
    if (file.size > 4 * 1024 * 1024) throw new TranscriptError('This browser couldn’t read the sound in this file. Try an MP4 (H.264/AAC) file.', 'no-audio');
    parts = [{ audio: file, start: 0, end: 0 }];
  }
  const done: Transcript[] = [];
  for (const [i, p] of parts.entries()) {
    done.push(await sendAudio(p.audio, ask, (stage, progress) => onStage(stage, parts.length > 1 ? (i + (progress ?? 0)) / parts.length : progress), signal));
  }
  const t = done.length === 1 ? done[0] : joinParts(done, parts);
  return ask.language === 'hinglish' ? latin(t) : t;
}

/** Joins the transcripts of overlapping parts: times moved to the whole file's, each word kept once. */
function joinParts(done: Transcript[], parts: { start: number; end: number }[]): Transcript {
  const words: TranscriptWord[] = [];
  const segments: Transcript['segments'] = [];
  done.forEach((t, i) => {
    const from = i === 0 ? -Infinity : parts[i].start + OVERLAP / 2;
    const to = i === done.length - 1 ? Infinity : parts[i].end - OVERLAP / 2;
    const move = <T extends { start: number; end: number }>(x: T) => ({ ...x, start: x.start + parts[i].start, end: x.end + parts[i].start });
    const inside = (x: { start: number }) => x.start >= from && x.start < to;
    words.push(...t.words.map(move).filter(inside));
    segments.push(...t.segments.map(move).filter(inside));
  });
  return { text: words.map((w) => w.word).join(' '), words, segments, language: done[0]?.language ?? '', duration: parts[parts.length - 1].end, incomplete: done.some((t) => t.incomplete) || undefined };
}

/** Sends one piece of audio to /api/transcribe and waits for its words. */
async function sendAudio(audio: Blob, ask: Ask, onStage: (stage: TranscriptStage, progress: number | null) => void, signal: AbortSignal): Promise<Transcript> {
  const hinglish = ask.language === 'hinglish';
  const query = new URLSearchParams({
    language: CODES[ask.language] ?? (/^[a-z]{2}$/.test(ask.language) ? ask.language : 'auto'),
    // large-v3 ignores the Hinglish prompt and writes Devanagari, so Hinglish always uses turbo.
    model: ask.accuracy === 'better' && !hinglish ? 'whisper-large-v3' : 'whisper-large-v3-turbo',
  });
  if (hinglish || ask.prompt) query.set('prompt', ask.prompt || HINGLISH_PROMPT);

  onStage('uploading', null);
  let res: Response;
  try {
    res = await fetch(`/api/transcribe?${query}`, { method: 'POST', body: audio, signal, headers: { 'Content-Type': audio.type || 'application/octet-stream' } });
  } catch {
    signal.throwIfAborted();
    throw new TranscriptError('The transcription server can’t be reached. Check your connection and try again.', 'network');
  }
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null);
    throw new TranscriptError(body?.error ?? `Transcription failed (${res.status}).`, body?.code ?? 'failed');
  }

  // One JSON object a line, as the server gets through each step.
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;
    let end: number;
    while ((end = buffer.indexOf('\n')) >= 0) {
      const line = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (line.error) throw new TranscriptError(line.error, line.code);
      if (line.stage === 'done') return line.transcript as Transcript;
      // The server's own extraction step is instant for audio this small.
      if (line.stage === 'transcribing') onStage('transcribing', line.progress ?? null);
    }
  }
  throw new TranscriptError('The server stopped before the transcript was finished. Try again.', 'failed');
}

/**
 * Hinglish is written in English letters, but Whisper sometimes switches to Hindi or Punjabi
 * script for a stretch, above all over music: those words are written in Hinglish letters rather
 * than lost. A stray letter from any other alphabet ("akثر") goes; a word with nothing left goes too.
 */
function latin(t: Transcript): Transcript {
  const fix = (s: string) => romanize(s).replace(/[^\p{Script=Latin}\p{N}\p{P}\s]/gu, '');
  const words = t.words.map((w) => ({ ...w, word: fix(w.word) })).filter((w) => /[\p{L}\p{N}]/u.test(w.word));
  return { ...t, words, text: fix(t.text).replace(/\s+/g, ' ').trim(), segments: t.segments.map((s) => ({ ...s, text: fix(s.text).trim() })) };
}
