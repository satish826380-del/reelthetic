/**
 * Referral links look like /signup?ref=CODE. The code is kept in localStorage under this key until the dashboard
 * claims the sign-up bonus with it (POST /api/account/welcome), then removed.
 */
export const REF_KEY = 'reelthetic:ref';

/** Saves a ?ref=CODE from the current address, if there is one. */
export function rememberReferral() {
  const ref = new URLSearchParams(location.search).get('ref')?.trim();
  if (ref && /^[A-Za-z2-9]{8}$/.test(ref)) localStorage.setItem(REF_KEY, ref.toUpperCase());
}
