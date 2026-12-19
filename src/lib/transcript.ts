import { useEffect, useState } from 'react';
import { romanize } from './romanize';
import type { Transcript } from '../types';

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
}

/** The server isn't there (a static host, or an old build): the caller can fall back to on-device Whisper. */
export class NoServer extends Error {}

/** A failure the server explained, in words fit for the user. */
export class TranscriptError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
  }
}

export type TranscriptStage = 'uploading' | 'extracting' | 'transcribing';

export async function hasSpeechServer() {
  try {
    return (await fetch('/api/transcribe', { cache: 'no-store', signal: AbortSignal.timeout(5000) })).status === 204;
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
export function privacyNote(server: boolean | null, language: string, accuracy: 'fast' | 'better') {
  if (server === null) return 'Checking transcription availability…';
  if (server) return 'Your file uploads to the app server. Only audio goes to Groq for transcription.';
  const size = language === 'hinglish' ? 'about 100 MB' : accuracy === 'fast' ? 'about 80 MB' : 'about 250 MB';
  return `If the server stays unavailable, Whisper runs on your device (first download ${size}). If it reconnects, the app uploads your file and sends audio to Groq.`;
}

/** Sends one file to /api/transcribe, which runs Groq's Whisper on the server, and waits for the words. */
export async function requestTranscript(file: Blob, ask: Ask, onStage: (stage: TranscriptStage, progress: number | null) => void, signal: AbortSignal): Promise<Transcript> {
  const hinglish = ask.language === 'hinglish';
  const query = new URLSearchParams({
    language: CODES[ask.language] ?? 'auto',
    // large-v3 ignores the Hinglish prompt and writes Devanagari, so Hinglish always uses turbo.
    model: ask.accuracy === 'better' && !hinglish ? 'whisper-large-v3' : 'whisper-large-v3-turbo',
  });
  if (hinglish) query.set('prompt', HINGLISH_PROMPT);

  onStage('uploading', null);
  let res: Response;
  try {
    res = await fetch(`/api/transcribe?${query}`, { method: 'POST', body: file, signal, headers: { 'Content-Type': file.type || 'application/octet-stream' } });
  } catch {
    signal.throwIfAborted();
    throw new NoServer('The transcription server isn’t reachable.');
  }
  if (res.status === 404) throw new NoServer('There’s no transcription server here.');
  if (!res.ok || !res.body) {
    const body = await res.json().catch(() => null);
    if (body?.code === 'no-key') throw new NoServer(body.error);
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
      if (line.stage === 'done') return hinglish ? latin(line.transcript) : (line.transcript as Transcript);
      onStage(line.stage, line.progress ?? null);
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
