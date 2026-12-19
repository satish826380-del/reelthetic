/** GET /api/projects/:id: the project, its media, latest timeline, versions and recent renders. PATCH { title?, style_id? }. */
import { handle, requireUser } from '../../../../../server/auth.ts';
import { analysisRow, jobOut, latestTimeline, mediaOut, ownProject, projectJobs, projectMedia, timelineVersions, updateProject } from '../../../../../server/projects.ts';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (request: Request, { params }: Ctx) => {
  const user = await requireUser(request);
  const project = await ownProject(user, (await params).id);
  return Response.json({
    project,
    media: await Promise.all((await projectMedia(project.id)).map(async (m) => ({ ...mediaOut(m), analysis: (await analysisRow(m.id))?.status ?? null }))),
    timeline: await latestTimeline(project.id),
    versions: await timelineVersions(project.id),
    renders: (await projectJobs(project.id)).map(jobOut),
  }, { headers: { 'Cache-Control': 'no-store' } });
});

export const PATCH = handle(async (request: Request, { params }: Ctx) => {
  const user = await requireUser(request);
  const body = (await request.json().catch(() => ({}))) as { title?: unknown; style_id?: unknown };
  const patch: { title?: string; style_id?: string | null } = {};
  if (typeof body.title === 'string') patch.title = body.title;
  if (typeof body.style_id === 'string' || body.style_id === null) patch.style_id = body.style_id as string | null;
  return Response.json({ project: await updateProject(user, (await params).id, patch) });
});
