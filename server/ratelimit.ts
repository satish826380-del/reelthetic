/**
 * Rate limits, counted per key in fixed windows. The site runs as many short-lived copies on Vercel, so the
 * count that matters is kept in Postgres (table rate_limits, migration 008) where every copy sees it. Each copy
 * also counts in memory: that stops a flood without touching the database, and is all there is while the table
 * is missing or the database can't be reached.
 */
import { createHmac } from 'node:crypto';
import { exec, one } from './db/index.ts';
import { OAuthError } from './oauth.ts';

interface Memory {
  windows: Map<string, { resets: number; n: number }>;
  /** Don't ask the database again before this time: it had no table, or failed. */
  retryAt: number;
}
const g = globalThis as { __reelLimits?: Memory };
const memory = (g.__reelLimits ??= { windows: new Map(), retryAt: 0 });

function tooMany(wait: number) {
  const s = Math.max(1, Math.ceil(wait));
  const e = new OAuthError(429, 'rate_limited', `Too many requests. Try again in ${s < 90 ? `${s} seconds` : `${Math.ceil(s / 60)} minutes`}.`);
  e.retryAfter = s;
  return e;
}

/** Throws 429 once `key` is used more than `max` times in `seconds`, counted in this copy of the server only. */
export function limitHere(key: string, max: number, seconds: number) {
  const now = Date.now();
  const w = memory.windows.get(key);
  if (!w || w.resets <= now) {
    memory.windows.set(key, { resets: now + seconds * 1000, n: 1 });
    if (memory.windows.size > 10_000) for (const [k, v] of memory.windows) if (v.resets <= now) memory.windows.delete(k);
    return;
  }
  if (++w.n > max) throw tooMany((w.resets - now) / 1000);
}

/** Keys hold emails and network addresses, so only a keyed hash of them is stored. */
const hashed = (key: string) =>
  createHmac('sha256', process.env.OAUTH_SECRET || process.env.STORAGE_SIGNING_SECRET || 'reelthetic').update(key).digest('base64url');

/** Throws 429 once `key` is used more than `max` times in `seconds`, counted across every copy of the server. */
export async function limit(key: string, max: number, seconds: number) {
  limitHere(key, max, seconds);
  if (Date.now() < memory.retryAt) return;
  let row: { n: number; wait: number } | undefined;
  try {
    row = await one<{ n: number; wait: number }>(
      `INSERT INTO rate_limits AS r (key, n, resets_at) VALUES (?, 1, now() + make_interval(secs => ?))
       ON CONFLICT (key) DO UPDATE SET
         n = CASE WHEN r.resets_at <= now() THEN 1 ELSE r.n + 1 END,
         resets_at = CASE WHEN r.resets_at <= now() THEN excluded.resets_at ELSE r.resets_at END
       RETURNING r.n, ceil(extract(epoch FROM r.resets_at - now()))::int AS wait`,
      hashed(key), seconds,
    );
  } catch (e) {
    memory.retryAt = Date.now() + 60_000;
    console.warn('[ratelimit] counting in memory only:', e instanceof Error ? e.message : e);
    return;
  }
  if (row && row.n > max) throw tooMany(row.wait);
}

/** Drops finished windows. */
export async function sweepLimits() {
  await exec('DELETE FROM rate_limits WHERE resets_at < now()').catch(() => {});
}

/**
 * The caller's network address, for limits. Vercel writes the first two headers itself, so a caller can't fake
 * them; x-forwarded-for is only for running elsewhere. One home connection owns a whole /64 of IPv6 addresses,
 * so those count as one.
 */
export function clientIp(request: Request) {
  const h = request.headers;
  const ip = (h.get('x-vercel-forwarded-for') ?? h.get('x-real-ip') ?? h.get('x-forwarded-for') ?? '').split(',')[0].trim().toLowerCase();
  if (!ip) return 'local';
  const v4 = ip.match(/^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/)?.[1];
  if (v4) return v4;
  if (!ip.includes(':')) return ip.slice(0, 64);
  const [head, tail] = ip.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return `${full.slice(0, 4).map((p) => p.replace(/^0+(?=.)/, '')).join(':')}::/64`.slice(0, 64);
}
