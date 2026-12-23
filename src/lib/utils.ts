export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
