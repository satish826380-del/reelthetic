export const FPS = 30;

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ');
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const round = (v: number, places = 2) => Math.round(v * 10 ** places) / 10 ** places;

let n = 0;
export const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${++n}`;

const pad = (v: number) => String(v).padStart(2, '0');

/** 00:07:15 as minutes:seconds:frames */
export function timecode(t: number) {
  const frames = Math.round(Math.max(0, t) * FPS);
  const s = Math.floor(frames / FPS);
  return `${pad(Math.floor(s / 60))}:${pad(s % 60)}:${pad(frames % FPS)}`;
}

/** 0:07 */
export function shortTime(t: number) {
  const s = Math.max(1, Math.round(t));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

/** Repeatable pseudo-random waveform peaks, 0–1. */
export function peak(seed: string, i: number) {
  let h = 7;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  const r = Math.abs(Math.sin((i + 1) * 12.9898 + h) * 43758.5453) % 1;
  const phrase = 0.55 + 0.45 * Math.sin(i * 0.035 + h);
  const beat = i % 8 === 0 ? 1 : 0.62;
  return clamp((0.25 + r * 0.75) * (0.45 + phrase * 0.55) * beat, 0.08, 1);
}
