import { create } from 'zustand';

import type { User as AuthUser } from '@supabase/supabase-js';
import { SIGN_IN_MISSING, supabase } from '../lib/supabase';

/**
 * Who is signed in, through Supabase Auth (email and password). The session itself lives in Supabase's
 * cookies, which the server reads (server/auth.ts). A copy of the name and email in localStorage lets
 * the first render know someone is signed in before Supabase answers.
 */
export interface User {
  name: string;
  email: string;
}

const KEY = 'reelthetic:user';
/** The cookie the old stand-in sign-in set; cleared so the server never trusts it. */
const OLD_COOKIE = 'reelthetic_user';

const toUser = (u: AuthUser | null | undefined): User | null =>
  u?.email ? { email: u.email, name: String(u.user_metadata?.name ?? '').trim() || u.email.split('@')[0] } : null;

const TOUR = 'reelthetic:tour-done';

function load(): User | null {
  // A copy only: onAuthStateChange below confirms or clears it as soon as Supabase answers.
  try {
    const u = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return typeof u?.name === 'string' && typeof u?.email === 'string' ? u : null;
  } catch {
    return null;
  }
}

function remember(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage can be blocked; the session then lasts until reload.
  }
}

function tourDone() {
  try {
    return localStorage.getItem(TOUR) !== null;
  } catch {
    return true;
  }
}

interface SessionState {
  user: User | null;
  tour: boolean;
  /** Resolves to an error message to show, or null when signed in (or, for sign-up, waiting on email confirmation: see `confirm`). */
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (name: string, email: string, password: string) => Promise<{ error: string | null; confirm: boolean }>;
  signOut: () => Promise<void>;
  startTour: () => void;
  endTour: () => void;
}

const initial = typeof window === 'undefined' ? null : load();
if (typeof document !== 'undefined') document.cookie = `${OLD_COOKIE}=; path=/; max-age=0; samesite=lax`;

export const useSession = create<SessionState>()((set) => ({
  user: initial,
  tour: !tourDone(),
  signIn: async (email, password) => {
    const sb = supabase();
    if (!sb) return SIGN_IN_MISSING;
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (!error) return null;
    if (error.code === 'invalid_credentials') return 'That email and password don’t match an account.';
    if (error.code === 'email_not_confirmed') return 'Confirm your email first: open the link we sent you.';
    return error.message;
  },
  signUp: async (name, email, password) => {
    const sb = supabase();
    if (!sb) return { error: SIGN_IN_MISSING, confirm: false };
    const { data, error } = await sb.auth.signUp({
      email,
      password,
      options: { data: { name }, emailRedirectTo: `${window.location.origin}/signin` },
    });
    if (error) return { error: error.code === 'user_already_exists' ? 'There’s already an account with that email. Sign in instead.' : error.message, confirm: false };
    return { error: null, confirm: !data.session };
  },
  signOut: async () => {
    await supabase()?.auth.signOut();
    // Without Supabase there is no session to end; still forget the local copy.
    remember(KEY, null);
    useSession.setState({ user: null });
  },
  startTour: () => set({ tour: true }),
  endTour: () => {
    remember(TOUR, '1');
    set({ tour: false });
  },
}));

// Keeps the store in step with Supabase: sign-in, sign-out, token refresh, and other tabs.
if (typeof window !== 'undefined') {
  const sb = supabase();
  // Without Supabase nobody can be signed in, whatever an old copy in localStorage says.
  if (!sb) {
    remember(KEY, null);
    useSession.setState({ user: null });
  }
  sb?.auth.onAuthStateChange((_event, session) => {
    const user = toUser(session?.user);
    remember(KEY, user ? JSON.stringify(user) : null);
    useSession.setState({ user });
  });
}
