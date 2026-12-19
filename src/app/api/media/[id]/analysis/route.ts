/**
 * GET /api/media/:id/analysis: transcript, pauses, face track, mask and thumbnail links of one video.
 * ?summary=1 gives just the status and counts (for polling).
 */
import { HttpError, handle, requireUser } from '../../../../../../server/auth.ts';
import { ownMediaAnalysis } from '../../../../../../server/projects.ts';

export const runtime = 'nodejs';

export const GET = handle(async (request: Request, { params }: { params: Promise<{ id: string }> }) => {
  const user = await requireUser(request);
  const a = await ownMediaAnalysis(user, (await params).id);
  if (!a) throw new HttpError(404, 'This media has no analysis.');
  if (new URL(request.url).searchParams.get('summary')) {
    const t = a.transcript as { words?: unknown[]; language?: string } | null;
    const f = a.face_summary as { coverage?: number } | null;
    return Response.json({ analysis: {
      media_id: a.media_id, status: a.status, progress: a.progress, stage: a.stage, error: a.error, warnings: a.warnings,
      words: t?.words?.length ?? null, language: t?.language ?? null, pauses: Array.isArray(a.pauses) ? (a.pauses as unknown[]).length : null,
      face_coverage: f?.coverage ?? null, thumbnails: a.thumbnails?.urls.length ?? 0, mask: !!a.mask,
    } }, { headers: { 'Cache-Control': 'no-store' } });
  }
  return Response.json({ analysis: a }, { headers: { 'Cache-Control': 'no-store' } });
});
