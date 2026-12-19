/** POST /api/worker/claim { worker_id, types? }: the next queued job of those types, or 204. Worker token only. */
import { HttpError, handle, isWorker } from '../../../../../server/auth.ts';
import { claimJob, type JobType } from '../../../../../server/projects.ts';

export const runtime = 'nodejs';

export const POST = handle(async (request: Request) => {
  if (!isWorker(request)) throw new HttpError(401, 'Worker token required.');
  const { worker_id, types } = (await request.json().catch(() => ({}))) as { worker_id?: string; types?: JobType[] };
  // Workers from before prepare jobs existed send no types: they only get renders.
  const job = await claimJob(String(worker_id || 'worker').slice(0, 64), Array.isArray(types) ? types : undefined);
  return job ? Response.json(job) : new Response(null, { status: 204 });
});
