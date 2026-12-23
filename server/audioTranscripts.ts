/**
 * Transcripts for audio uploaded straight from Claude's code sandbox, so Claude can caption and cut a
 * video the user attached in the chat. The video never comes here: the sandbox extracts a small mono
 * audio file and POSTs it to a one-time upload link. Groq's Whisper transcribes it, only the transcript
 * text is kept, and the audio is dropped.
 */
import { createHash, randomBytes } from 'node:crypto';
import type { User } from './auth.ts';
import { HttpError } from './auth.ts';
import { exec, json, newId, now, one } from './db/index.ts';
import type { Transcript } from '../src/types';
import { TranscribeError, transcribeAudio } from './transcribe.ts';

/** Vercel refuses request bodies over 4.5 MB; at 32 kbit/s mono that is about 16 minutes of speech. */
export const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
/** Long enough for the user to open the upload page and pick the video too. */
const UPLOAD_TTL_S = 2 * 60 * 60;
/** A gap between words at least this long counts as a pause (a natural cut point). */
const PAUSE_S = 0.35;
/** What an upload link's token looks like. */
const TOKEN = /^[A-Za-z0-9_-]{40,60}$/;

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const nowS = () => Math.floor(Date.now() / 1000);

interface Row {
  id: string;
  user_id: string;
  name: string;
  language: string;
  prompt: string;
  upload_expires_at: number;
  status: 'waiting' | 'running' | 'done' | 'failed';
  transcript: string | null;
  error: string | null;
  created_at: string;
}

/** Makes a transcript slot and a one-time upload link for its audio. */
export async function startTranscription(user: User, clientId: string, origin: string, opts: { name?: string; language?: string; prompt?: string }) {
  const id = newId();
  const token = randomBytes(32).toString('base64url');
  const language = /^(auto|[a-z]{2})$/.test(opts.language ?? '') ? opts.language! : 'auto';
  await exec(
    'INSERT INTO audio_transcripts (id, user_id, client_id, name, language, prompt, upload_hash, upload_expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
    id, user.id, clientId, (opts.name ?? '').slice(0, 200), language, (opts.prompt ?? '').slice(0, 800), sha(token), nowS() + UPLOAD_TTL_S,
  );
  return { id, uploadUrl: `${origin}/api/audio-transcripts/${token}`, pageUrl: `${origin}/transcribe/${token}`, expiresInS: UPLOAD_TTL_S };
}

/** Takes the uploaded audio for the slot behind `token`, transcribes it and keeps the transcript. */
export async function receiveAudio(token: string, audio: Blob) {
  if (!TOKEN.test(token)) throw new HttpError(404, 'Unknown upload link.');
  // Claim the slot in one statement, so a link can't be used twice even by two requests at once.
  const row = await one<Row>(
    "UPDATE audio_transcripts SET upload_hash = NULL, status = 'running', updated_at = ? WHERE upload_hash = ? AND upload_expires_at >= ? AND status = 'waiting' RETURNING *",
    now(), sha(token), nowS(),
  );
  if (!row) throw new HttpError(404, 'This upload link is unknown, already used or expired. Call start_transcription again for a new one.');
  try {
    const t = await transcribeAudio(audio, { language: row.language, prompt: row.prompt || undefined });
    if (!t.words.length) throw new TranscribeError('No speech was found in this audio.', 422, 'no-audio');
    await exec("UPDATE audio_transcripts SET status = 'done', transcript = ?, error = NULL, updated_at = ? WHERE id = ?", JSON.stringify(t), now(), row.id);
    return { id: row.id, words: t.words.length, duration_s: t.duration };
  } catch (e) {
    // Claude and the user read this, so anything unexpected stays in the server's log.
    if (!(e instanceof TranscribeError)) console.error('[audio-transcripts]', e);
    const message = e instanceof TranscribeError ? e.message : 'Transcription failed on the server.';
    await exec("UPDATE audio_transcripts SET status = 'failed', error = ?, updated_at = ? WHERE id = ?", message, now(), row.id);
    throw e instanceof TranscribeError ? new HttpError(e.status, message) : e;
  }
}

/** What the upload page shows before the user picks the video. The link is not used up by this. */
export async function slotInfo(token: string) {
  if (!TOKEN.test(token)) return null;
  const row = await one<Row>('SELECT * FROM audio_transcripts WHERE upload_hash = ?', sha(token));
  if (!row || row.upload_expires_at < nowS() || row.status !== 'waiting') return null;
  return { name: row.name, language: row.language, prompt: row.prompt, expires_in_s: row.upload_expires_at - nowS() };
}

/** A transcript in a safe, bounded shape (from the browser, which made it through /api/transcribe). */
export function cleanTranscript(t: Partial<Transcript> | null | undefined, fallbackDuration = 0): Transcript {
  const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0);
  const words = (Array.isArray(t?.words) ? t.words : []).slice(0, 100_000)
    .filter((w) => w && typeof w.word === 'string' && w.word.trim())
    .map((w) => ({ word: w.word.trim().slice(0, 100), start: num(w.start), end: num(w.end) }));
  const segments = (Array.isArray(t?.segments) ? t.segments : []).slice(0, 20_000)
    .filter((q) => q && typeof q.text === 'string').map((q) => ({ text: q.text.slice(0, 2000), start: num(q.start), end: num(q.end) }));
  const duration = num(t?.duration) || fallbackDuration || (words.length ? words[words.length - 1].end : 0);
  return { language: typeof t?.language === 'string' ? t.language.slice(0, 20) : '', text: words.map((w) => w.word).join(' '), words, segments, duration };
}

/**
 * Takes a finished transcript for the slot behind `token`: the user opened the upload page in their own
 * browser (Claude's sandbox couldn't reach this app), picked the video, and the browser transcribed its audio.
 */
export async function receiveTranscript(token: string, transcript: Partial<Transcript>) {
  if (!TOKEN.test(token)) throw new HttpError(404, 'Unknown upload link.');
  const t = cleanTranscript(transcript);
  if (!t.words.length) throw new HttpError(422, 'No speech was found in this video.');
  const row = await one<Row>(
    "UPDATE audio_transcripts SET upload_hash = NULL, status = 'done', transcript = ?, error = NULL, updated_at = ? WHERE upload_hash = ? AND upload_expires_at >= ? AND status = 'waiting' RETURNING id",
    JSON.stringify(t), now(), sha(token), nowS(),
  );
  if (!row) throw new HttpError(404, 'This link is unknown, already used or expired. Ask Claude for a new one.');
  return { id: row.id, words: t.words.length, duration_s: t.duration };
}

/** Gaps between words long enough to cut at. */
export function pausesOf(words: { start: number; end: number }[], duration: number) {
  const out: { start: number; end: number; duration: number }[] = [];
  const add = (start: number, end: number) => end - start >= PAUSE_S && out.push({ start: r3(start), end: r3(end), duration: r3(end - start) });
  if (words.length) add(0, words[0].start);
  for (let i = 1; i < words.length; i++) add(words[i - 1].end, words[i].start);
  if (words.length && duration) add(words[words.length - 1].end, duration);
  return out;
}
const r3 = (n: number) => Math.round(n * 1000) / 1000;

/** One of the user's transcripts, with pauses worked out. */
export async function getTranscription(user: User, id: string) {
  const row = await one<Row>('SELECT * FROM audio_transcripts WHERE id = ? AND user_id = ?', id, user.id);
  if (!row) throw new HttpError(404, 'No such transcription.');
  const base = { transcription_id: row.id, name: row.name, status: row.status, error: row.error };
  if (row.status === 'waiting') {
    return { ...base, note: row.upload_expires_at < nowS() ? 'The upload link expired before any audio arrived. Call start_transcription again.' : 'Waiting for the audio. If your sandbox could not reach the upload_url, give the user the upload_page_url from start_transcription: they open it, pick the same video, and the transcript arrives here. Then call get_transcript again.' };
  }
  if (row.status !== 'done') return base;
  const t = json<Transcript | null>(row.transcript, null);
  if (!t) return { ...base, status: 'failed', error: 'The stored transcript is unreadable.' };
  return { ...base, language: t.language, duration_s: t.duration, text: t.text, words: t.words, segments: t.segments, pauses: pausesOf(t.words, t.duration) };
}
