/** PUT /api/worker/jobs/:id/files?worker_id=&name=proxy.mp4|mask.mp4|thumbs/0001.jpg: a prepare job's output file. */
import { HttpError, handle, isWorker } from '../../../../../../../server/auth.ts';
import { preparedKey } from '../../../../../../../server/projects.ts';
import { put } from '../../../../../../../server/storage.ts';

export const runtime = 'nodejs';

export const PUT = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  if (!isWorker(request)) throw new HttpError(401, 'Worker token required.');
  const q = new URL(request.url).searchParams;
  const key = await preparedKey((await params).id, q.get('worker_id') ?? '', q.get('name') ?? '');
  if (!request.body) throw new HttpError(400, 'Send the file as the body.');
  return Response.json({ bytes: await put(key, request.body) });
});
