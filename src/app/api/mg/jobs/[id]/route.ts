/** GET /api/mg/jobs/:id: the job's stage, progress and result. */
import { getJob } from '../../../../../../server/mg/jobs.ts';

export const runtime = 'nodejs';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const job = await getJob((await params).id);
  if (!job) return Response.json({ error: 'No such job.' }, { status: 404 });
  return Response.json(job, { headers: { 'Cache-Control': 'no-store' } });
}
