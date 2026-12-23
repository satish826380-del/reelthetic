/**
 * Who is calling: the Supabase Auth session in the request's cookies (set by src/lib/supabase.ts in the
 * browser), checked with Supabase. The server keeps its own user row per email, and every query
 * filters on that row's id.
 */
import { createServerClient, parseCookieHeader } from '@supabase/ssr';
import type { User as AuthUser } from '@supabase/supabase-js';
import { creditsEnabled } from './credits.ts';
import { exec, newId, one } from './db/index.ts';

export interface User {
  id: string;
  email: string;
  name: string;
}

export class HttpError extends Error {
  readonly status: number;
  /** For a 429: seconds until it's worth trying again. */
  retryAfter?: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function userByEmail(email: string, name = ''): Promise<User> {
  const e = email.trim().toLowerCase();
  const found = await one<User>('SELECT id, email, name FROM users WHERE email = ?', e);
  if (found) return found;
  const user = { id: newId(), email: e, name: name || e.split('@')[0] };
  await exec('INSERT INTO users (id, email, name) VALUES (?, ?, ?) ON CONFLICT (email) DO NOTHING', user.id, user.email, user.name);
  return (await one<User>('SELECT id, email, name FROM users WHERE email = ?', e))!;
}

/**
 * The account behind a Supabase sign-in. Once linked, the sign-in's own id decides, not the email: someone who
 * later takes over an address (or changes theirs to it) doesn't get the account that was made with it.
 */
async function accountFor(authId: string, email: string, name: string): Promise<User> {
  // Before credits are on, the users.auth_id column (migration 005) may not exist yet.
  if (!creditsEnabled()) return userByEmail(email, name);
  const linked = () => one<User>('SELECT id, email, name FROM users WHERE auth_id = ?', authId);
  const found = await linked();
  if (found) {
    const now = email.trim().toLowerCase();
    if (found.email === now) return found;
    // They changed their email. If another account holds the new one, both keep what they have.
    const moved = await exec('UPDATE users SET email = ? WHERE id = ?', now, found.id).catch(() => null);
    return moved ? { ...found, email: now } : found;
  }
  const user = await userByEmail(email, name);
  // Row level security on the credit tables matches rows to the Supabase sign-in through this id.
  const { changes } = await exec('UPDATE users SET auth_id = ? WHERE id = ? AND auth_id IS NULL', authId, user.id);
  if (changes) return user;
  // Taken: by this same sign-in in a request running alongside, or by someone else's.
  const again = await linked();
  if (again) return again;
  throw new HttpError(403, 'The account with this email belongs to a different sign-in.');
}

export const USE_GOOGLE = 'This account signs in with Google. Choose “Continue with Google”.';

/** Was this session made with a password? The token's `amr` lists how. Only read it from a token Supabase accepted. */
export function madeWithPassword(accessToken: string): boolean {
  try {
    const { amr } = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString('utf8')) as { amr?: (string | { method?: string })[] };
    return !!amr?.some((m) => (typeof m === 'string' ? m : m.method) === 'password');
  } catch {
    return true;
  }
}

/**
 * Sign-ups don't prove the email address, so someone could make an account with another person's address and wait.
 * When the real owner then comes in through Google, Supabase joins the two. From that moment only Google opens the
 * account, and whatever was connected to it before is cut off.
 */
async function ownedThroughGoogle(user: AuthUser, account: User, accessToken: string) {
  const google = user.identities?.find((i) => i.provider === 'google');
  if (!google || !user.identities!.some((i) => i.provider === 'email')) return;
  if (madeWithPassword(accessToken)) throw new HttpError(403, USE_GOOGLE);
  if (google.created_at) {
    await exec('UPDATE oauth_tokens SET revoked = 1 WHERE user_id = ? AND revoked = 0 AND created_at < ?', account.id, new Date(google.created_at).toISOString());
  }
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
  const account = await accountFor(data.user.id, data.user.email, String(data.user.user_metadata?.name ?? '').trim().slice(0, 80));
  const { data: { session } } = await client.auth.getSession();
  await ownedThroughGoogle(data.user, account, session?.access_token ?? '');
  return account;
}

export async function requireUser(request: Request): Promise<User> {
  const u = await currentUser(request);
  if (!u) throw new HttpError(401, 'Sign in first.');
  return u;
}

/** Wraps a route handler: HttpErrors become JSON replies, anything else a 500. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response> | Response) {
  return async (...args: A) => {
    try {
      return await fn(...args);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message }, { status: e.status, headers: e.retryAfter ? { 'Retry-After': String(e.retryAfter) } : undefined });
      console.error(e);
      return Response.json({ error: 'Something went wrong on the server.' }, { status: 500 });
    }
  };
}
