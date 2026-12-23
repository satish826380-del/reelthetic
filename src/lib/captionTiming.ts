import type { Word } from '../types';

/** Distribute a segment or multi-word token when individual timings are unavailable. */
export function splitTimedText({ text, start, end }: Word): Word[] {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  const step = (end - start) / parts.length;
  return parts.map((part, i) => ({ text: part, start: start + i * step, end: start + (i + 1) * step }));
}
