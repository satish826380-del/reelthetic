/**
 * POST /api/projects/:id/media?name=clip.mp4&language=auto|hi|en|hinglish with the file as the raw body.
 * Stores the original and, for a video, queues its prepare job (proxy, transcript, faces, masks, thumbnails).
 */
import { HttpError, handle, requireUser } from '../../../../../../server/auth.ts';
import { addMedia, isLanguage } from '../../../../../../server/projects.ts';

export const runtime = 'nodejs';
const MAX = 4 * 1024 ** 3;

export const POST = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(request);
  if (Number(request.headers.get('content-length') ?? 0) > MAX) throw new HttpError(413, 'That file is too big (4 GB at most).');
  if (!request.body) throw new HttpError(400, 'Send the file as the request body.');
  const q = new URL(request.url).searchParams;
  const language = q.get('language') ?? 'auto';
  if (!isLanguage(language)) throw new HttpError(400, 'language must be auto, hi, en or hinglish.');
  return Response.json({ media: await addMedia(user, (await params).id, q.get('name') || 'upload.mp4', request.body, language) }, { status: 201 });
});
