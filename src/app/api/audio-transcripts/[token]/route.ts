/**
 * POST /api/audio-transcripts/<token>: the one-time upload link from the start_transcription tool.
 * Body: a small, already-extracted audio file (mp3, m4a, ogg/opus, wav or flac), at most 4 MB.
 * Or, from the upload page (/transcribe/<token>) in the user's own browser: { transcript } as JSON, made
 * there through /api/transcribe. Used when Claude's sandbox can't reach this app.
 * GET tells the page the video's name and language. No session: the link itself is the permission, and it
 * works once. Audio is transcribed and dropped.
 */
import { handle, HttpError } from '../../../../../server/auth.ts';
import { MAX_AUDIO_BYTES, receiveAudio, receiveTranscript, slotInfo } from '../../../../../server/audioTranscripts.ts';
import { limit } from '../../../../../server/ratelimit.ts';

export const runtime = 'nodejs';
export const maxDuration = 120;

const TOKEN = /^[A-Za-z0-9_-]{40,60}$/;

export const GET = handle(async (_request: Request, { params }: { params: Promise<{ token: string }> }) => {
  const token = (await params).token;
  const info = TOKEN.test(token) ? await slotInfo(token) : null;
  if (!info) throw new HttpError(404, 'This link is unknown, already used or expired. Ask Claude for a new one.');
  return Response.json(info, { headers: { 'Cache-Control': 'no-store' } });
});

const TYPES = /^(audio\/(mpeg|mp3|mp4|m4a|x-m4a|aac|ogg|opus|webm|wav|x-wav|wave|flac|x-flac)|video\/(mp4|webm)|application\/octet-stream)$/;

export const POST = handle(async (request: Request, { params }: { params: Promise<{ token: string }> }) => {
  limit(`audio-upload:${request.headers.get('x-forwarded-for') ?? 'local'}`, 20, 60);
  const token = (await params).token;
  if (!TOKEN.test(token)) throw new HttpError(404, 'Unknown upload link.');
  const type = (request.headers.get('content-type') ?? 'application/octet-stream').split(';')[0].trim().toLowerCase();
  if (type === 'application/json') {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_AUDIO_BYTES) throw new HttpError(413, 'The transcript is too large.');
    const body = (await request.json().catch(() => null)) as { transcript?: object } | null;
    if (!body?.transcript) throw new HttpError(400, 'Send { transcript }.');
    const result = await receiveTranscript(token, body.transcript);
    return Response.json({ ok: true, transcription_id: result.id, words: result.words, duration_s: result.duration_s });
  }
  if (!TYPES.test(type)) throw new HttpError(415, 'Send the audio as the raw request body with an audio Content-Type, e.g. audio/mpeg.');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_AUDIO_BYTES) throw new HttpError(413, 'The audio is over 4 MB. Re-encode it mono, 16 kHz, 32 kbit/s, or split it.');
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.byteLength > MAX_AUDIO_BYTES) throw new HttpError(413, 'The audio is over 4 MB. Re-encode it mono, 16 kHz, 32 kbit/s, or split it.');
  if (bytes.byteLength < 1000) throw new HttpError(400, 'The body is empty or too small to be audio.');
  const ext = type.includes('ogg') || type.includes('opus') ? 'ogg' : type.includes('wav') ? 'wav' : type.includes('flac') ? 'flac' : type.includes('mp4') || type.includes('m4a') || type.includes('aac') ? 'm4a' : type.includes('webm') ? 'webm' : 'mp3';
  const result = await receiveAudio(token, new File([bytes], `audio.${ext}`, { type }));
  return Response.json({ ok: true, transcription_id: result.id, words: result.words, duration_s: result.duration_s, next: 'Call get_transcript with this transcription_id.' });
});
