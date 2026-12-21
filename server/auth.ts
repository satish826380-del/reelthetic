/**
 * Who is calling: the Supabase Auth session in the request's cookies (set by src/lib/supabase.ts in the
 * browser), checked with Supabase. The server keeps its own user row per email, and every query
 * filters on that row's id.
 *
 * The render worker authenticates with `Authorization: Bearer $WORKER_TOKEN` instead (see `isWorker`).
 */
import { timingSafeEqual } from 'node:crypto';
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import { creditsEnabled } from './credits.ts';
import { exec, newId, one } from './db/index.ts';

export interface User {
  id: string;
  email: string;
  name: string;
}

export class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function userByEmail(email: string, name = ''): Promise<User> {
  const e = email.trim().toLowerCase();
  const found = await one<User>('SELECT id, email, name FROM users WHERE email = ?', e);
  if (found) return found;
  const user = { id: newId(), email: e, name: name || e.split('@')[0] };
  await exec('INSERT INTO users (id, email, name) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING', user.id, user.email, user.name);
  return (await one<User>('SELECT id, email, name FROM users WHERE email = ?', e))!;
}

/** The signed-in user, or null. Supabase checks the session token, so a forged cookie gets nowhere. */
export async function currentUser(request: Request): Promise<User | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  const cookies = parseCookieHeader(request.headers.get('cookie') ?? '').map((c) => ({ name: c.name, value: c.value ?? '' }));
  if (!cookies.some((c) => c.name.startsWith('sb-'))) return null;
  // Route handlers only read the session here; the browser client refreshes it and rewrites the cookies.
  const client = createServerClient(url, key, { cookies: { getAll: () => cookies, setAll: () => {} } });
  const { data, error } = await client.auth.getUser();
  if (error || !data.user?.email) return null;
  const name = String(data.user.user_metadata?.name ?? '').trim();
  const user = await userByEmail(data.user.email, name);
  // Row level security on the credit tables matches rows to the Supabase sign-in through this id. Only once
  // credits are on: before that the users.auth_id column (migration 005) may not exist yet.
  if (creditsEnabled()) await exec('UPDATE users SET auth_id = ? WHERE id = ? AND auth_id IS NULL', data.user.id, user.id).catch(() => {});
  return user;
}

export async function requireUser(request: Request): Promise<User> {
  const u = await currentUser(request);
  if (!u) throw new HttpError(401, 'Sign in first.');
  return u;
}

export function isWorker(request: Request) {
  const token = process.env.WORKER_TOKEN;
  if (!token) return false;
  const got = Buffer.from((request.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, ''));
  const want = Buffer.from(token);
  return got.length === want.length && timingSafeEqual(got, want);
}

/** Wraps a route handler: HttpErrors become JSON replies, anything else a 500. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response> | Response) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status });
      console.error(e);
      return Response.json({ error: 'Something went wrong on the server.' }, { status: 500 });
    }
  };
}
