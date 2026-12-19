/**
 * POST /api/mg/jobs?name=clip.mp4&language=auto|hi|en
 * Body: the video, raw. Starts a motion-graphics job and replies { id }.
 * GET /api/mg/jobs: the settings the upload page needs.
 */
import { createWriteStream } from 'node:fs';
import { rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';
import { MG_CONFIG } from '../../../../../server/mg/config.ts';
import { jobDir, newJob, startJob } from '../../../../../server/mg/jobs.ts';
import { MgError } from '../../../../../server/mg/proc.ts';
import { isMotionStyle } from '../../../../lib/motionStyles.ts';

export const runtime = 'nodejs';

const MAX_UPLOAD = 1024 ** 3;
const fail = (status: number, error: string) => Response.json({ error }, { status });

export function GET() {
  return Response.json({ maxSeconds: MG_CONFIG.maxSeconds, extensions: MG_CONFIG.extensions, planner: MG_CONFIG.planProvider });
}

export async function POST(request: Request) {
  const query = new URL(request.url).searchParams;
  const style = query.get('style');
  if (style !== null && !isMotionStyle(style)) return fail(400, 'Unknown motion style.');
  const name = query.get('name') ?? '';
  const language = ['auto', 'hi', 'en'].includes(query.get('language') ?? '') ? query.get('language')! : 'auto';
  if (Number(request.headers.get('content-length') ?? 0) > MAX_UPLOAD) return fail(413, 'That file is too big (1 GB at most).');
  if (!request.body) return fail(400, 'Send the video as the request body.');

  let created;
  try {
    created = await newJob(name, language, style ?? undefined);
    const aspect = query.get('aspect');
    if (style && (aspect === '16:9' || aspect === '1:1')) created.job.aspect = aspect;
  } catch (e) {
    return e instanceof MgError ? fail(e.status, e.message) : fail(500, 'Couldn’t start the job.');
  }
  try {
    await pipeline(Readable.fromWeb(request.body as WebStream), createWriteStream(created.path));
  } catch {
    await rm(jobDir(created.job.id), { recursive: true, force: true });
    return fail(400, 'The upload didn’t arrive in full. Try again.');
  }
  try {
    await startJob(created.job);
  } catch (e) {
    return e instanceof MgError ? fail(e.status, e.message) : fail(500, 'Couldn’t start the job.');
  }
  return Response.json({ id: created.job.id }, { status: 201 });
}
