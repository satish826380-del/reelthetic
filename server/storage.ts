/**
 * File storage: originals, proxies, SFX and rendered MP4s, in the private Supabase Storage bucket
 * `reelthetic` (SUPABASE_STORAGE_BUCKET). Only the server touches the bucket, with SUPABASE_SECRET_KEY.
 *
 * Links stay the app's own: /api/files/<key>?exp=&sig= is signed here without a network call, so the
 * browser, the render worker and Claude can fetch a file without a session. That route checks the
 * signature, then redirects to a short-lived Supabase download link.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { Readable } from 'node:stream';

const BUCKET = process.env.SUPABASE_STORAGE_BUCKET || 'reelthetic';

function secret() {
  const s = process.env.STORAGE_SIGNING_SECRET || process.env.WORKER_TOKEN;
  if (s) return s;
  if (process.env.NODE_ENV === 'production' && !process.env.ALLOW_DEV_SECRETS) throw new Error('Set STORAGE_SIGNING_SECRET.');
  return 'dev-only-signing-secret';
}

function supabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error('Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY to store files.');
  return { url: url.replace(/\/$/, ''), headers: { apikey: key, Authorization: `Bearer ${key}` } };
}

/** Keys are `folder/name.ext`. */
export function checkKey(key: string) {
  if (!/^[\w-]+(\/[\w.-]+)+$/.test(key) || key.includes('..')) throw new Error(`Bad storage key: ${key}`);
  return key;
}

const objectUrl = (base: string, key: string) => `${base}/storage/v1/object/${BUCKET}/${checkKey(key).split('/').map(encodeURIComponent).join('/')}`;

const TYPES: Record<string, string> = { mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska', mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', json: 'application/json' };
export const typeOf = (key: string) => TYPES[key.split('.').pop()!.toLowerCase()] ?? 'application/octet-stream';

/** Stores a body under `key` (replacing what was there) and returns its size in bytes. */
export async function put(key: string, body: ReadableStream | Readable | Uint8Array): Promise<number> {
  const { url, headers } = supabase();
  let bytes = 0;
  const count = new TransformStream<Uint8Array, Uint8Array>({ transform(chunk, c) { bytes += chunk.byteLength; c.enqueue(chunk); } });
  const src: ReadableStream<Uint8Array> = body instanceof Uint8Array
    ? new Blob([new Uint8Array(body)]).stream()
    : body instanceof Readable ? (Readable.toWeb(body) as ReadableStream<Uint8Array>) : (body as ReadableStream<Uint8Array>);
  const res = await fetch(objectUrl(url, key), {
    method: 'POST',
    headers: { ...headers, 'Content-Type': typeOf(key), 'x-upsert': 'true', 'Cache-Control': '3600' },
    body: src.pipeThrough(count),
    duplex: 'half',
  } as RequestInit);
  if (!res.ok) throw new Error(`Storage upload failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  return bytes;
}

/** Whether file storage is set up (it needs SUPABASE_SECRET_KEY on the server). */
export const hasStorage = () => !!(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);

/**
 * A one-time link the browser can PUT a file to, straight into the bucket, so big videos never pass
 * through the app server (Vercel refuses request bodies over 4.5 MB). Valid two hours.
 */
export async function signedUploadUrl(key: string) {
  const { url, headers } = supabase();
  const res = await fetch(`${url}/storage/v1/object/upload/sign/${BUCKET}/${checkKey(key).split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body: '{}',
  });
  if (!res.ok) throw new Error(`Storage refused an upload link (${res.status}): ${(await res.text()).slice(0, 200)}`);
  const { url: path } = (await res.json()) as { url?: string };
  if (!path) throw new Error('Storage gave no upload link.');
  return `${url}/storage/v1${path}`;
}

/** Whether a stored file exists. */
export async function exists(key: string) {
  const { url, headers } = supabase();
  const res = await fetch(`${url}/storage/v1/object/info/${BUCKET}/${checkKey(key).split('/').map(encodeURIComponent).join('/')}`, { headers });
  return res.ok;
}

export async function remove(key: string) {
  const { url, headers } = supabase();
  await fetch(`${url}/storage/v1/object/${BUCKET}`, { method: 'DELETE', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [checkKey(key)] }) });
}

/** A Supabase download link for `key`, valid `seconds`; null when there's no such file. */
export async function storageUrl(key: string, seconds = 3600, download?: string) {
  const { url, headers } = supabase();
  const res = await fetch(`${url}/storage/v1/object/sign/${BUCKET}/${checkKey(key).split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn: seconds }),
  });
  if (!res.ok) return null;
  const { signedURL } = (await res.json()) as { signedURL?: string };
  if (!signedURL) return null;
  const link = new URL(`${url}/storage/v1${signedURL}`);
  if (download) link.searchParams.set('download', download);
  return link.toString();
}

const sign = (key: string, exp: number) => createHmac('sha256', secret()).update(`${key}\n${exp}`).digest('base64url');

export function appUrl() {
  return (process.env.APP_URL || `http://localhost:${process.env.PORT || 5173}`).replace(/\/$/, '');
}

/**
 * A URL anyone holding it can read until it expires (default 6 hours). Relative by default, so it works
 * whatever host the app is reached on; pass `appUrl()` as `base` for links that leave the app (Claude).
 */
export function signedUrl(key: string, seconds = 6 * 3600, base = '') {
  const exp = Math.floor(Date.now() / 1000) + seconds;
  return `${base}/api/files/${key}?exp=${exp}&sig=${sign(key, exp)}`;
}

export function verify(key: string, exp: string | null, sig: string | null) {
  if (!exp || !sig || !/^\d+$/.test(exp) || Number(exp) < Date.now() / 1000) return false;
  const want = Buffer.from(sign(key, Number(exp)));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}
