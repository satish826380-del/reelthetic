/** In-memory fixed-window rate limits, per key. One web process; move to a shared store if you run several. */
import { OAuthError } from './oauth.ts';

const windows = ((globalThis as { __reelLimits?: Map<string, { start: number; n: number }> }).__reelLimits ??= new Map());

/** Throws 429 once `key` is used more than `max` times in `seconds`. */
export function limit(key: string, max: number, seconds: number) {
  const now = Date.now();
  const w = windows.get(key);
  if (!w || now - w.start > seconds * 1000) {
    windows.set(key, { start: now, n: 1 });
    if (windows.size > 10_000) for (const [k, v] of windows) if (now - v.start > 3_600_000) windows.delete(k);
    return;
  }
  if (++w.n > max) throw new OAuthError(429, 'rate_limited', `Too many requests. Try again in ${Math.ceil((w.start + seconds * 1000 - now) / 1000)} s.`);
}
