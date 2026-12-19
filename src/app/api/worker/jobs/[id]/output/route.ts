/** PUT /api/worker/jobs/:id/output?worker_id=: the rendered MP4 as the raw body. Worker token only. */
import { HttpError, handle, isWorker } from '../../../../../../../server/auth.ts';
import { workerOwnsJob } from '../../../../../../../server/projects.ts';
import { put } from '../../../../../../../server/storage.ts';

export const runtime = 'nodejs';

export const PUT = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  if (!isWorker(request)) throw new HttpError(401, 'Worker token required.');
  const id = (await params).id;
  await workerOwnsJob(id, new URL(request.url).searchParams.get('worker_id') ?? '');
  if (!request.body) throw new HttpError(400, 'Send the MP4 as the body.');
  const bytes = await put(`renders/${id}.mp4`, request.body);
  return Response.json({ bytes });
});
