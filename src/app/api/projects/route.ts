/** GET /api/projects: the signed-in user's projects. POST { title }: a new one. */
import { handle, requireUser } from '../../../../server/auth.ts';
import { createProject, listProjects } from '../../../../server/projects.ts';

export const runtime = 'nodejs';

export const GET = handle(async (request: Request) => {
  const user = await requireUser(request);
  return Response.json({ projects: await listProjects(user) }, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = handle(async (request: Request) => {
  const user = await requireUser(request);
  const body = (await request.json().catch(() => ({}))) as { title?: unknown };
  return Response.json({ project: await createProject(user, typeof body.title === 'string' ? body.title : '') }, { status: 201 });
});
