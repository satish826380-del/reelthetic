import { create } from 'zustand';
import type { User as AuthUser } from '@supabase/supabase-js';
import { keepNext } from '../lib/next';

/**
 * Who is signed in, through Supabase Auth (Google, or email and password). The session itself lives in Supabase's
 * cookies, which the server reads (server/auth.ts). A copy of the name and email in localStorage lets
 * the page know someone is signed in before Supabase answers.
 *
 * Pages are drawn on the server first, where nobody is known yet, so the store starts empty and
 * `startSession` fills it once the page is running. Supabase's code loads then too, not before.
 */
export interface User {
  name: string;
  email: string;
}

const KEY = 'reelthetic:user';

const toUser = (u: AuthUser | null | undefined): User | null =>
  u?.email ? { email: u.email, name: String(u.user_metadata?.name ?? '').trim() || u.email.split('@')[0] } : null;

function load(): User | null {
  // A copy only: onAuthStateChange below confirms or clears it as soon as Supabase answers.
  try {
    const u = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return typeof u?.name === 'string' && typeof u?.email === 'string' ? { name: u.name, email: u.email } : null;
  } catch {
    return null;
  }
}

function remember(user: User | null) {
  try {
    if (user) localStorage.setItem(KEY, JSON.stringify(user));
    else localStorage.removeItem(KEY);
  } catch {
    // Storage can be blocked; the session then lasts until reload.
  }
  useSession.setState({ user, ready: true });
}

const auth = () => import('../lib/supabase');

/** Asks our server to sign in or up (it limits tries), then keeps the session Supabase made. */
async function ask(path: 'signin' | 'signup', body: object): Promise<{ error: string | null; confirm: boolean }> {
  try {
    const { supabase, SIGN_IN_MISSING } = await auth();
    const sb = supabase();
    if (!sb) return { error: SIGN_IN_MISSING, confirm: false };
    const r = await fetch(`/api/auth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const reply = (await r.json().catch(() => ({}))) as { error?: string; session?: { access_token: string; refresh_token: string } | null };
    if (!r.ok) return { error: reply.error ?? 'Something went wrong. Try again in a moment.', confirm: false };
    if (!reply.session) return { error: null, confirm: true };
    const { error } = await sb.auth.setSession(reply.session);
    return { error: error ? 'You’re signed in, but this browser couldn’t keep it. Try again.' : null, confirm: false };
  } catch {
    return { error: 'Couldn’t reach Reelthetic. Check your connection and try again.', confirm: false };
  }
}

interface SessionState {
  user: User | null;
  /** False until this browser has been asked who is signed in. */
  ready: boolean;
  /** True once Supabase itself has answered, so `user` is no longer only the local copy. */
  confirmed: boolean;
  /** Leaves for Google's sign-in, which comes back to /signin. Resolves only if it can't: to an error to show. */
  signInWithGoogle: () => Promise<string | null>;
  /** Resolves to an error message to show, or null when signed in (or, for sign-up, waiting on email confirmation: see `confirm`). */
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (name: string, email: string, password: string) => Promise<{ error: string | null; confirm: boolean }>;
  signOut: () => Promise<void>;
}

export const useSession = create<SessionState>()(() => ({
  user: null,
  ready: false,
  confirmed: false,
  signInWithGoogle: async () => {
    try {
      const { supabase, SIGN_IN_MISSING } = await auth();
      const sb = supabase();
      if (!sb) return SIGN_IN_MISSING;
      keepNext();
      const { error } = await sb.auth.signInWithOAuth({
        provider: 'google',
        // Always lets people pick: many have a work and a private account in one browser.
        options: { redirectTo: `${location.origin}/signin`, queryParams: { prompt: 'select_account' } },
      });
      return error ? 'Couldn’t open Google sign-in. Try again in a moment.' : null;
    } catch {
      return 'Couldn’t reach Google sign-in. Check your connection and try again.';
    }
  },
  signIn: async (email, password) => (await ask('signin', { email, password })).error,
  signUp: (name, email, password) => ask('signup', { name, email, password }),
  signOut: async () => {
    const { supabase } = await auth();
    await supabase()?.auth.signOut();
    // Without Supabase there is no session to end; still forget the local copy.
    remember(null);
  },
}));

let started = false;

/** Finds out who is signed in, then keeps the store in step with Supabase: sign-in, sign-out, token refresh, other tabs. */
export function startSession() {
  if (started) return;
  started = true;
  useSession.setState({ user: load(), ready: true });
  void auth().then(({ supabase }) => {
    const sb = supabase();
    // Without Supabase nobody can be signed in, whatever an old copy in localStorage says.
    if (!sb) {
      remember(null);
      return useSession.setState({ confirmed: true });
    }
    // Coming back from Google, the first answer waits until the code in the address has become a session.
    sb.auth.onAuthStateChange((_event, session) => {
      remember(toUser(session?.user));
      useSession.setState({ confirmed: true });
    });
  }, () => {});
}
