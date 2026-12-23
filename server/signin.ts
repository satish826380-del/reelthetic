/**
 * Email sign-in and sign-up, run on the server so tries can be limited (the browser used to call Supabase
 * itself). Supabase still checks the password and makes the session; the browser stores it (src/store/session.ts).
 */
import { createClient, type AuthError, type Session } from '@supabase/supabase-js';
import { HttpError, USE_GOOGLE } from './auth.ts';
import { clientIp, limit } from './ratelimit.ts';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Supabase keeps at most 72 bytes of a password. */
const MAX_PASSWORD = 72;
export const MIN_PASSWORD = 8;

const MINUTE = 60;
const HOUR = 60 * MINUTE;

function client() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new HttpError(503, 'Sign-in isn’t set up on this site yet.');
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
}

export function readLogin(b: Record<string, unknown>) {
  const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
  const password = typeof b.password === 'string' ? b.password : '';
  if (email.length > 254 || !EMAIL.test(email)) throw new HttpError(400, 'Enter a full email address, like you@example.com.');
  if (!password) throw new HttpError(400, 'Enter your password.');
  return { email, password };
}

/** Only what the browser needs to keep the session. */
const tokens = (s: Session) => ({ access_token: s.access_token, refresh_token: s.refresh_token });

function explain(e: AuthError): HttpError {
  switch (e.code) {
    case 'invalid_credentials':
      return new HttpError(401, 'That email and password don’t match an account.');
    case 'email_not_confirmed':
      return new HttpError(403, 'Confirm your email first: open the link we sent you.');
    case 'user_already_exists':
    case 'email_exists':
      return new HttpError(409, 'There’s already an account with that email. Sign in instead.');
    case 'weak_password':
      return new HttpError(400, 'That password is too easy to guess. Choose a longer or less common one.');
    case 'email_address_invalid':
      return new HttpError(400, 'That email address can’t be used. Check it for typing mistakes.');
    case 'signup_disabled':
    case 'email_provider_disabled':
      return new HttpError(403, 'New accounts are closed right now.');
    case 'user_banned':
      return new HttpError(403, 'This account is blocked.');
  }
  if (e.status === 429) return new HttpError(429, 'Too many tries right now. Wait a few minutes and try again.');
  console.error('[auth]', e.code, e.status, e.message);
  return new HttpError(502, 'Sign-in isn’t answering right now. Try again in a moment.');
}

/**
 * Three counts: one address trying one account (someone guessing a password), one address trying many accounts,
 * and one account tried from many addresses. The last is loose, so a stranger can't easily lock the owner out.
 */
export async function signIn(request: Request, b: Record<string, unknown>) {
  const { email, password } = readLogin(b);
  const ip = clientIp(request);
  await limit(`signin:${ip}:${email}`, 8, 10 * MINUTE);
  await limit(`signin:${ip}`, 40, 10 * MINUTE);
  await limit(`signin:${email}`, 60, HOUR);
  if (password.length > 1000) throw new HttpError(401, 'That email and password don’t match an account.');
  const sb = client();
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw explain(error);
  if (data.user.identities?.some((i) => i.provider === 'google')) {
    await sb.auth.signOut({ scope: 'local' }).catch(() => {});
    throw new HttpError(403, USE_GOOGLE);
  }
  return tokens(data.session);
}

/** `null` means Supabase sent a confirmation email instead of signing them in. */
export async function signUp(request: Request, b: Record<string, unknown>, origin: string) {
  const { email, password } = readLogin(b);
  const name = typeof b.name === 'string' ? b.name.trim().slice(0, 80) : '';
  if (!name) throw new HttpError(400, 'Enter your name.');
  if (password.length < MIN_PASSWORD) throw new HttpError(400, `Use at least ${MIN_PASSWORD} characters for the password.`);
  if (new TextEncoder().encode(password).byteLength > MAX_PASSWORD) throw new HttpError(400, `Use at most ${MAX_PASSWORD} characters for the password.`);
  const ip = clientIp(request);
  await limit(`signup:${email}`, 5, HOUR);
  // Phone networks put many people behind one address, so a few new accounts an hour from one are normal.
  await limit(`signup:${ip}`, 10, HOUR);
  const { data, error } = await client().auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: `${origin}/signin` } });
  if (error) throw explain(error);
  return data.session && tokens(data.session);
}
