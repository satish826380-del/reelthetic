/**
 * POST /api/projects/:id/media/register { name, kind: 'video'|'audio', info: { duration, size_bytes, width?, height?, fps?, has_audio? } }
 * Adds a file the editor holds, from what the browser read about it. Reply: { media, upload_url }:
 * PUT the file to upload_url (straight into storage; null when storage isn't set up), then POST
 * /api/media/:id/uploaded. Claude's connector sees the media as soon as it's registered.
 */
import { HttpError, handle, requireUser } from '../../../../../../../server/auth.ts';
import { registerMedia, type ClientInfo } from '../../../../../../../server/projects.ts';

export const runtime = 'nodejs';

export const POST = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(request);
  const body = (await request.json().catch(() => null)) as { name?: unknown; kind?: unknown; info?: ClientInfo } | null;
  if (!body || typeof body.name !== 'string' || !body.name.trim()) throw new HttpError(400, 'Give the file name.');
  if (body.kind !== 'video' && body.kind !== 'audio') throw new HttpError(400, 'kind must be video or audio.');
  if (!body.info || typeof body.info !== 'object') throw new HttpError(400, 'Give the file info.');
  return Response.json(await registerMedia(user, (await params).id, body.name, body.kind, body.info), { status: 201 });
});
