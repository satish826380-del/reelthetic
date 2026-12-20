/** POST /api/media/:id/uploaded { language? }: the browser finished its direct upload; queues the analysis. */
import { HttpError, handle, requireUser } from '../../../../../../server/auth.ts';
import { isLanguage, mediaUploaded } from '../../../../../../server/projects.ts';

export const runtime = 'nodejs';

export const POST = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(request);
  const { language = 'auto' } = (await request.json().catch(() => ({}))) as { language?: unknown };
  if (!isLanguage(language)) throw new HttpError(400, 'language must be auto, hi, en or hinglish.');
  return Response.json({ job_id: await mediaUploaded(user, (await params).id, language) });
});
