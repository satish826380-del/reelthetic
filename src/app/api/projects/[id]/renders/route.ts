/** POST /api/projects/:id/renders { type: "preview" | "final" }: queues a render of the latest timeline. */
import { HttpError, handle, requireUser } from '../../../../../../server/auth.ts';
import { createRenderJob, jobOut, ownProject, projectJobs } from '../../../../../../server/projects.ts';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (request: Request, { params }: Ctx) => {
  const user = await requireUser(request);
  return Response.json({ renders: (await projectJobs((await ownProject(user, (await params).id)).id)).map(jobOut) }, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = handle(async (request: Request, { params }: Ctx) => {
  const user = await requireUser(request);
  const { type } = ((await request.json().catch(() => ({}))) ?? {}) as { type?: unknown };
  if (type !== 'preview' && type !== 'final') throw new HttpError(400, 'type must be "preview" or "final".');
  return Response.json({ render: await createRenderJob(user, (await params).id, type) }, { status: 201 });
});
