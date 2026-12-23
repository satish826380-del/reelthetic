/**
 * Where to go after signing in. Someone connecting Claude arrives at /signin?next=/oauth/… and must end up back on
 * that consent page. Signing in with Google leaves the site in between, so the path waits in this tab's storage.
 */
const KEY = 'reelthetic:next';

/** Only the consent page, and only on this site: a link can't use sign-in to send people anywhere else. */
export const safeNext = (next: string | null | undefined) => (next && /^\/oauth\/authorize\?/.test(next) ? next : null);

const fromAddress = () => safeNext(new URLSearchParams(location.search).get('next'));

/** Call just before leaving for Google. */
export function keepNext() {
  const next = fromAddress();
  try {
    if (next) sessionStorage.setItem(KEY, next);
    else sessionStorage.removeItem(KEY);
  } catch {
    // Storage can be blocked; they then land on the dashboard and can start connecting again.
  }
}

export function waitingNext(): string | null {
  try {
    return fromAddress() ?? safeNext(sessionStorage.getItem(KEY));
  } catch {
    return fromAddress();
  }
}

export function forgetNext() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
