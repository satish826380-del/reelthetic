import { create } from 'zustand';
import type { User as AuthUser } from '@supabase/supabase-js';
import { keepNext } from '../lib/next';

/**
 * Who is signed in, through Supabase Auth (Google). The session itself lives in Supabase's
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

interface SessionState {
  user: User | null;
  /** False until this browser has been asked who is signed in. */
  ready: boolean;
  /** True once Supabase itself has answered, so `user` is no longer only the local copy. */
  confirmed: boolean;
  /** Leaves for Google's sign-in, which comes back to /signin. Resolves only if it can't: to an error to show. */
  signInWithGoogle: () => Promise<string | null>;
  /** After the server refused the session: asks Supabase, which clears it if it was ended elsewhere (signing out ends it on every device). */
  recheck: () => Promise<void>;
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
  recheck: async () => {
    const { supabase } = await auth();
    await supabase()?.auth.getUser();
  },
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
