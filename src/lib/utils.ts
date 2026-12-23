export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
/** A date as people here write it: 5 Jan 2027. */
export const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
