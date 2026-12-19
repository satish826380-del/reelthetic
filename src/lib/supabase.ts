import { createBrowserClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';

/**
 * The browser's Supabase client. It keeps the session in cookies, so API routes can read who is signed in.
 * Null when the site was built without the two NEXT_PUBLIC_SUPABASE_* settings: pages still load, and
 * sign-in explains what is missing. (Next.js bakes NEXT_PUBLIC_ values in at build time, so after adding
 * them on the host, build the site again.)
 */
let client: SupabaseClient | null | undefined;

export const SIGN_IN_MISSING =
  'Sign-in isn’t set up on this site yet: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY were missing when it was built.';

export function supabase(): SupabaseClient | null {
  if (client !== undefined) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  client = url && key ? createBrowserClient(url, key) : null;
  if (!client && typeof window !== 'undefined') console.warn(SIGN_IN_MISSING);
  return client;
}
