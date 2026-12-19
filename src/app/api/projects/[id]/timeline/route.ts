/**
 * GET /api/projects/:id/timeline[?version=n]: the latest (or a given) timeline version.
 * PUT { timeline, note? }: validates it and saves it as a new version. Replies { version }.
 */
import { HttpError, handle, requireUser } from '../../../../../../server/auth.ts';
import { latestTimeline, ownProject, saveTimeline, timelineAt } from '../../../../../../server/projects.ts';

export const runtime = 'nodejs';
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (request: Request, { params }: Ctx) => {
  const user = await requireUser(request);
  const project = await ownProject(user, (await params).id);
  const v = new URL(request.url).searchParams.get('version');
  if (v) {
    const timeline = await timelineAt(project.id, Number(v));
    if (!timeline) throw new HttpError(404, 'No such version.');
    return Response.json({ version: Number(v), timeline });
  }
  return Response.json(await latestTimeline(project.id) ?? { version: 0, timeline: null }, { headers: { 'Cache-Control': 'no-store' } });
});

export const PUT = handle(async (request: Request, { params }: Ctx) => {
  const user = await requireUser(request);
  const body = (await request.json().catch(() => null)) as { timeline?: unknown; note?: unknown } | null;
  if (!body?.timeline) throw new HttpError(400, 'Send { timeline }.');
  return Response.json(await saveTimeline(user, (await params).id, body.timeline, typeof body.note === 'string' ? body.note : ''), { status: 201 });
});
