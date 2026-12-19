/** GET /api/styles/:id[?version=N]: one style with its full preset (sound names already replaced by sfx ids). */
import { HttpError, handle, requireUser } from '../../../../../server/auth.ts';
import { getStyle } from '../../../../../server/styles.ts';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (request: Request, { params }: Ctx) => {
  await requireUser(request);
  const v = Number(new URL(request.url).searchParams.get('version')) || undefined;
  const style = await getStyle((await params).id, v);
  if (!style) throw new HttpError(404, 'No such style.');
  return Response.json({ style }, { headers: { 'Cache-Control': 'no-store' } });
});
