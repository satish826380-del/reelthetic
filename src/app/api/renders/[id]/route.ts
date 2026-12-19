/** GET /api/renders/:id: status, progress, output URL and report of one render. */
import { handle, requireUser } from '../../../../../server/auth.ts';
import { jobOut, ownJob } from '../../../../../server/projects.ts';

export const runtime = 'nodejs';

export const GET = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(request);
  return Response.json({ render: jobOut(await ownJob(user, (await params).id)) }, { headers: { 'Cache-Control': 'no-store' } });
});
