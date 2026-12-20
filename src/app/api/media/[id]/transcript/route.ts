/** PUT /api/media/:id/transcript { transcript, language? }: keeps the editor's transcript, so Claude gets the words. */
import { HttpError, handle, requireUser } from '../../../../../../server/auth.ts';
import { isLanguage, saveMediaTranscript } from '../../../../../../server/projects.ts';
import type { Transcript } from '../../../../../../src/types';

export const runtime = 'nodejs';

export const PUT = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(request);
  const body = (await request.json().catch(() => null)) as { transcript?: Transcript; language?: unknown } | null;
  if (!body?.transcript) throw new HttpError(400, 'Send { transcript }.');
  const language = isLanguage(body.language) ? body.language : 'auto';
  return Response.json(await saveMediaTranscript(user, (await params).id, body.transcript, language));
});
