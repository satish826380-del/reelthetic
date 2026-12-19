/** GET /api/styles: every editing style (newest version of each preset), for the style picker. */
import { handle, requireUser } from '../../../../server/auth.ts';
import { listStyles } from '../../../../server/styles.ts';

export const runtime = 'nodejs';

export const GET = handle(async (request: Request) => {
  await requireUser(request);
  return Response.json({ styles: await listStyles() }, { headers: { 'Cache-Control': 'no-store' } });
});
