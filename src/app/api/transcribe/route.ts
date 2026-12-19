/**
 * POST /api/transcribe: runs Groq's Whisper on the server, so GROQ_API_KEY never reaches the browser.
 *
 * Body: the video file, raw (Content-Type: video/* or audio/*).
 * Query: language=auto|hi|en|…, model=whisper-large-v3-turbo|whisper-large-v3, prompt=spelling hints.
 * Reply: newline-delimited JSON, one line per step:
 *   {"stage":"extracting"}  {"stage":"transcribing","progress":0}  {"stage":"done","transcript":{…}}
 * or, on failure, {"error":"Readable message","code":"daily-limit"}.
 */
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { MODELS, TranscribeError, transcribeVideo, type WhisperModel } from '../../../../server/transcribe';

export const runtime = 'nodejs';
// Long videos take a while: ffmpeg, then up to several Groq requests.
export const maxDuration = 300;

/** Uploads bigger than this are refused. */
const MAX_UPLOAD = 2 * 1024 ** 3;

const fail = (status: number, error: string, code = 'failed') => Response.json({ error, code }, { status });

/** Tells the app the server is here (it falls back to on-device Whisper when it isn't). */
export function GET() {
  return new Response(null, { status: process.env.GROQ_API_KEY ? 204 : 503, headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(request: Request) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return fail(500, 'Transcription isn’t set up: GROQ_API_KEY is missing on the server.', 'no-key');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD) return fail(413, 'That file is too big to transcribe (2 GB at most).');
  if (!request.body) return fail(400, 'Send the video as the request body.');

  const query = new URL(request.url).searchParams;
  const model = query.get('model');
  const dir = await mkdtemp(join(tmpdir(), 'reelthetic-upload-'));
  const file = join(dir, 'upload');
  try {
    await pipeline(Readable.fromWeb(request.body as WebStream), createWriteStream(file));
  } catch {
    await rm(dir, { recursive: true, force: true });
    return fail(400, 'The upload didn’t arrive in full. Try again.');
  }

  const encoder = new TextEncoder();
  const abort = new AbortController();
  const signal = AbortSignal.any([abort.signal, request.signal]);
  const stream = new ReadableStream<Uint8Array>({
    cancel() { abort.abort(); },
    async start(controller) {
      const send = (line: object) => !signal.aborted && controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`));
      try {
        const transcript = await transcribeVideo(file, {
          apiKey, signal,
          language: query.get('language') ?? 'auto',
          model: (MODELS as readonly string[]).includes(model ?? '') ? (model as WhisperModel) : undefined,
          prompt: query.get('prompt') ?? undefined,
          onStage: (stage, progress) => send({ stage, progress }),
        });
        send({ stage: 'done', transcript });
      } catch (e) {
        if (signal.aborted) return;
        if (!(e instanceof TranscribeError)) console.error('[transcribe]', e);
        send(e instanceof TranscribeError ? { error: e.message, code: e.code } : { error: 'Transcription failed on the server.', code: 'failed' });
      } finally {
        await rm(dir, { recursive: true, force: true });
        if (!abort.signal.aborted) controller.close();
      }
    },
  });
  return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store' } });
}
