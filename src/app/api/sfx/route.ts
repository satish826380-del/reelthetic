/**
 * GET /api/sfx?tags=a,b: the sound library (only sounds carrying every tag given).
 * POST /api/sfx?name=<original file name>&tags=a,b with the file as the body: adds or updates one sound,
 * measuring its length, loudest point and loudness with FFmpeg.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { HttpError, handle, requireUser } from '../../../../server/auth.ts';
import { importSfx, listSfx } from '../../../../server/sfx.ts';

export const runtime = 'nodejs';
const MAX = 50 * 1024 * 1024;
const split = (v: string | null) => (v ?? '').split(',').map((t) => t.trim()).filter(Boolean);

export const GET = handle(async (request: Request) => {
  await requireUser(request);
  const tags = split(new URL(request.url).searchParams.get('tags'));
  return Response.json({ sfx: await listSfx(tags) }, { headers: { 'Cache-Control': 'no-store' } });
});

export const POST = handle(async (request: Request) => {
  await requireUser(request);
  const q = new URL(request.url).searchParams;
  const name = (q.get('name') ?? '').trim();
  if (!/\.(mp3|wav|m4a|aac|ogg|flac|aiff?)$/i.test(name) || /[\\/]/.test(name)) throw new HttpError(400, 'Give the original file name, e.g. ?name=Swish Whoosh.MP3');
  const body = new Uint8Array(await request.arrayBuffer());
  if (!body.length) throw new HttpError(400, 'The file is empty.');
  if (body.length > MAX) throw new HttpError(413, 'Sound files can be up to 50 MB.');
  const dir = await mkdtemp(join(tmpdir(), 'sfx-'));
  try {
    const file = join(dir, 'upload' + name.slice(name.lastIndexOf('.')));
    await writeFile(file, body);
    return Response.json({ sfx: await importSfx(name, file, split(q.get('tags'))) }, { status: 201 });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, `Could not read that sound: ${(e as Error).message.slice(0, 300)}`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
