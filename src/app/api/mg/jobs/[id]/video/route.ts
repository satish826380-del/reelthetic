/**
 * GET /api/mg/jobs/:id/video?kind=output|original[&download=1]
 * Streams the finished edit (or the upload), with Range support so the player can seek.
 */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { getJob, jobDir } from '../../../../../../../server/mg/jobs.ts';

export const runtime = 'nodejs';

const TYPES: Record<string, string> = { '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm' };

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const job = await getJob((await params).id);
  if (!job) return new Response('Not found', { status: 404 });
  const query = new URL(request.url).searchParams;
  const original = query.get('kind') === 'original';
  if (!original && job.stage !== 'done') return new Response('Not ready', { status: 409 });
  const file = join(jobDir(job.id), original ? `original${job.ext}` : 'output.mp4');
  const size = (await stat(file).catch(() => null))?.size;
  if (size == null) return new Response('Not found', { status: 404 });

  const headers: Record<string, string> = {
    'Content-Type': original ? TYPES[job.ext] ?? 'application/octet-stream' : 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store',
  };
  if (query.get('download')) {
    const base = job.fileName.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '_') || 'reel';
    headers['Content-Disposition'] = `attachment; filename="${base}-motion.mp4"`;
  }

  const range = /bytes=(\d*)-(\d*)/.exec(request.headers.get('range') ?? '');
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
    if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    const body = Readable.toWeb(createReadStream(file, { start, end })) as ReadableStream;
    return new Response(body, { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) } });
  }
  return new Response(Readable.toWeb(createReadStream(file)) as ReadableStream, { headers: { ...headers, 'Content-Length': String(size) } });
}
