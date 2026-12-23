/**
 * POST /api/transcribe: runs Groq's Whisper on the server, so GROQ_API_KEY never reaches the browser.
 *
 * Only for the upload page (/transcribe/<token>): the header `X-Upload-Token` must be a link that
 * start_transcription made and nobody has used yet. Sending audio here doesn't use the link up, because long
 * audio comes in several parts; each link may send at most PARTS of them.
 * Body: raw audio (the browser takes the sound out of the video first: Ogg/Opus or WAV), at most 4 MB. Where
 * ffmpeg exists the full pipeline runs (caching, refilling skipped speech); where it doesn't (Vercel), the
 * audio goes to Groq as it is.
 * Query: language=auto|hi|en|…, model=whisper-large-v3-turbo|whisper-large-v3, prompt=spelling hints.
 * Reply: newline-delimited JSON, one line per step:
 *   {"stage":"extracting"}  {"stage":"transcribing","progress":0}  {"stage":"done","transcript":{…}}
 * or, on failure, {"error":"Readable message","code":"daily-limit"}.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MAX_AUDIO_BYTES, slotInfo } from '../../../../server/audioTranscripts.ts';
import { handle, HttpError } from '../../../../server/auth.ts';
import { readBytes } from '../../../../server/body.ts';
import { clientIp, limit } from '../../../../server/ratelimit.ts';
import { MODELS, TranscribeError, transcribeAudio, transcribeVideo, type WhisperModel } from '../../../../server/transcribe.ts';

export const runtime = 'nodejs';
export const maxDuration = 300;

/** Audio parts one upload link may send, over its two hours. */
const PARTS = 40;

export const POST = handle(async (request: Request) => {
  await limit(`transcribe:${clientIp(request)}`, 60, 600);
  const token = request.headers.get('x-upload-token') ?? '';
  if (!(await slotInfo(token))) throw new HttpError(401, 'This link is unknown, already used or expired. Ask Claude for a new one.');
  await limit(`transcribe-link:${token}`, PARTS, 7200);

  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) throw new HttpError(503, 'Transcription isn’t set up on this site.');
  const bytes = await readBytes(request, MAX_AUDIO_BYTES, 'That sound file is too big to transcribe.');
  if (!bytes.byteLength) throw new HttpError(400, 'Send the audio as the request body.');

  const query = new URL(request.url).searchParams;
  const model = query.get('model');
  const language = query.get('language') ?? '';
  const type = (request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase();
  const ext = type.includes('ogg') || type.includes('opus') ? 'ogg' : type.includes('wav') ? 'wav' : type.includes('webm') ? 'webm' : type.includes('mpeg') || type.includes('mp3') ? 'mp3' : type.includes('flac') ? 'flac' : 'mp4';

  const encoder = new TextEncoder();
  const abort = new AbortController();
  const signal = AbortSignal.any([abort.signal, request.signal]);
  const stream = new ReadableStream<Uint8Array>({
    cancel() { abort.abort(); },
    async start(controller) {
      const send = (line: object) => !signal.aborted && controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      let dir: string | undefined;
      try {
        const options = {
          signal,
          language: /^[a-z]{2}$/.test(language) ? language : 'auto',
          model: (MODELS as readonly string[]).includes(model ?? '') ? (model as WhisperModel) : undefined,
          prompt: query.get('prompt')?.slice(0, 800) || undefined,
        };
        let transcript;
        try {
          dir = await mkdtemp(join(tmpdir(), 'reelthetic-upload-'));
          const file = join(dir, `upload.${ext}`);
          await writeFile(file, bytes);
          transcript = await transcribeVideo(file, { ...options, apiKey, onStage: (stage, progress) => send({ stage, progress }) });
        } catch (e) {
          // No ffmpeg on this host (Vercel): the browser already sent small audio, which Groq takes as it is.
          if (!(e instanceof TranscribeError && e.code === 'no-ffmpeg')) throw e;
          send({ stage: 'transcribing', progress: 0 });
          transcript = await transcribeAudio(new File([bytes], `audio.${ext}`, { type: type || 'application/octet-stream' }), options);
        }
        send({ stage: 'done', transcript });
      } catch (e) {
        if (signal.aborted) return;
        if (!(e instanceof TranscribeError)) console.error('[transcribe]', e);
        send(e instanceof TranscribeError ? { error: e.message, code: e.code } : { error: 'Transcription failed on the server.', code: 'failed' });
      } finally {
        if (dir) await rm(dir, { recursive: true, force: true });
        if (!abort.signal.aborted) controller.close();
      }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
});
