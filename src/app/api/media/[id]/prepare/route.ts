/** POST /api/media/:id/prepare { language? }: runs the analysis again, e.g. in another language. */
import { HttpError, handle, requireUser } from '../../../../../../server/auth.ts';
import { isLanguage, reprepare } from '../../../../../../server/projects.ts';

export const runtime = 'nodejs';

export const POST = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(request);
  const { language = 'auto' } = (await request.json().catch(() => ({}))) as { language?: unknown };
  if (!isLanguage(language)) throw new HttpError(400, 'language must be auto, hi, en or hinglish.');
  return Response.json({ job_id: await reprepare(user, (await params).id, language) }, { status: 202 });
});
