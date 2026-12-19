/** The worker's side of the app's HTTP API: claim, progress, file uploads, downloads. */
import { createReadStream, createWriteStream, existsSync } from 'node:fs';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import { hostname, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebStream } from 'node:stream/web';

export const APP = (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
export const TOKEN = process.env.WORKER_TOKEN || '';
export const ID = process.env.WORKER_ID || `${hostname()}-${process.pid}`;
export const WORK = process.env.WORK_DIR || join(tmpdir(), 'reelthetic-worker');
export const CACHE = join(WORK, 'cache');

export const log = (...a: unknown[]) => console.log(new Date().toISOString(), ...a);

export async function api(path: string, init: RequestInit & { duplex?: 'half' } = {}) {
  const res = await fetch(`${APP}${path}`, { ...init, headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', ...(init.headers ?? {}) } });
  if (!res.ok && res.status !== 204) throw new Error(`${init.method ?? 'GET'} ${path}: ${res.status} ${await res.text().catch(() => '')}`);
  return res;
}

export const post = (path: string, body: unknown) => api(path, { method: 'POST', body: JSON.stringify(body) });

/** Sends a local file as the body of a PUT. */
export const putFile = (path: string, file: string, type = 'application/octet-stream') =>
  api(path, { method: 'PUT', headers: { 'content-type': type }, body: Readable.toWeb(createReadStream(file)) as ReadableStream, duplex: 'half' });

/** Downloads once per id; later jobs reuse the cached file. `url` may be relative to the app. */
export async function fetchTo(url: string, id: string) {
  await mkdir(CACHE, { recursive: true });
  const ext = (new URL(url, APP).pathname.match(/\.\w+$/)?.[0] ?? '.bin').toLowerCase();
  const file = join(CACHE, `${id.replace(/[^\w-]/g, '_')}${ext}`);
  if (existsSync(file) && (await stat(file)).size > 0) return file;
  const res = await fetch(new URL(url, APP));
  if (!res.ok || !res.body) throw new Error(`Download failed (${res.status}) for ${id}`);
  const part = `${file}.part`;
  await pipeline(Readable.fromWeb(res.body as WebStream), createWriteStream(part));
  await rm(file, { force: true });
  await rename(part, file);
  return file;
}

/** Progress reporter for one job: at most once a second unless forced. Doubles as the heartbeat. */
export function progressFor(jobId: string) {
  let last = 0;
  return async (p: number, stage: string, force = false) => {
    if (!force && Date.now() - last < 1000) return;
    last = Date.now();
    await post(`/api/worker/jobs/${jobId}`, { worker_id: ID, progress: p, stage }).catch((e) => log('progress:', e.message));
  };
}
export type Progress = ReturnType<typeof progressFor>;
