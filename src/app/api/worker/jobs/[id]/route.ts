/**
 * POST /api/worker/jobs/:id, worker token only:
 *   { worker_id, progress, stage }            progress and heartbeat
 *   { worker_id, done: true, report }         finished (the MP4 was PUT to ./output first)
 *   { worker_id, error }                      failed
 */
import { HttpError, handle, isWorker } from '../../../../../../server/auth.ts';
import { completeJob, failJob, reportProgress } from '../../../../../../server/projects.ts';

export const runtime = 'nodejs';

export const POST = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  if (!isWorker(request)) throw new HttpError(401, 'Worker token required.');
  const id = (await params).id;
  const b = (await request.json().catch(() => ({}))) as { worker_id?: string; progress?: number; stage?: string; done?: boolean; report?: unknown; error?: string };
  const worker = String(b.worker_id ?? '');
  if (b.error) await failJob(id, worker, String(b.error));
  else if (b.done) await completeJob(id, worker, `renders/${id}.mp4`, b.report ?? {});
  else await reportProgress(id, worker, Number(b.progress ?? 0), String(b.stage ?? ''));
  return Response.json({ ok: true });
});
