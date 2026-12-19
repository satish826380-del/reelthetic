import type { Clip, MediaItem, Transcript, TranscriptSegment, TranscriptWord, Word } from '../types';

export function spokenSources(clips: Clip[], media: MediaItem[], track: 'video' | 'audio') {
  const key = track === 'video' ? 'videoUrl' : 'audioUrl';
  const used = new Set(clips.filter((c) => c.track === track).map((c) => c[key]));
  return media.filter((m) => m[key] && used.has(m[key]));
}

/** Join consecutive shots of the same recording before mapping words across the cuts. */
export function reelTranscript(clips: Clip[], media: MediaItem[], transcripts: Record<string, Transcript>): Transcript {
  const words: TranscriptWord[] = [];
  const segments: TranscriptSegment[] = [];
  let language = '';
  let duration = 0;
  for (const track of ['video', 'audio'] as const) {
    const key = track === 'video' ? 'videoUrl' : 'audioUrl';
    const sources = new Map(media.filter((m) => m[key]).map((m) => [m[key], transcripts[m.id]]));
    const runs: Clip[] = [];
    for (const c of clips.filter((c) => c.track === track && c[key]).sort((a, b) => a.start - b.start)) {
      const last = runs.at(-1);
      if (last && last[key] === c[key] && last.speed === c.speed &&
          Math.abs(last.start + last.duration - c.start) < 1e-5 &&
          Math.abs(last.inPoint + last.duration * last.speed - c.inPoint) < 1e-5) {
        last.duration += c.duration;
      } else runs.push({ ...c });
    }
    for (const c of runs) {
      const t = sources.get(c[key]);
      if (!t) continue;
      const from = c.inPoint;
      const to = from + c.duration * c.speed;
      const place = (s: number) => c.start + (Math.min(to, Math.max(from, s)) - from) / c.speed;
      for (const w of t.words) {
        // Keep a word cut at the start if most of it is still audible.
        const mid = (w.start + w.end) / 2;
        if (mid >= from && mid < to) {
          language ||= t.language;
          words.push({ word: w.word, start: place(w.start), end: place(w.end) });
        }
      }
      for (const s of t.segments) {
        if (s.end > from && s.start < to) segments.push({ text: s.text, start: place(s.start), end: place(s.end) });
      }
      duration = Math.max(duration, c.start + c.duration);
    }
    if (words.length) break;
    segments.length = 0;
    duration = 0;
  }
  words.sort((a, b) => a.start - b.start);
  segments.sort((a, b) => a.start - b.start);
  return { text: words.map((w) => w.word).join(' '), words, segments, language, duration };
}

const PER_CAPTION = 6;
const LONGEST = 2.8;
const PAUSE = 0.3;

/** Distribute a segment or multi-word token when individual timings are unavailable. */
export function splitTimedText({ text, start, end }: Word): Word[] {
  const parts = text.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return [];
  const step = (end - start) / parts.length;
  return parts.map((part, i) => ({ text: part, start: start + i * step, end: start + (i + 1) * step }));
}

/** Phrase boundaries are absolute. Word times inside each caption are relative to its start. */
export function wordsToCues(input: Word[], duration: number) {
  const words = input
    .filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end) && w.start < duration && w.end >= 0 && w.end >= w.start)
    .map((w) => ({ ...w, start: Math.max(0, w.start), end: Math.min(duration, w.end) }))
    .flatMap(splitTimedText)
    .sort((a, b) => a.start - b.start);
  const groups: Word[][] = [];
  for (const w of words) {
    const group = groups.at(-1);
    const prev = group?.at(-1);
    if (!group || !prev || (w.start > prev.start && (
      group.length >= PER_CAPTION || w.start - prev.end > PAUSE ||
      w.end - group[0].start > LONGEST || /[.?!।…]$/.test(prev.text) || (prev.text.endsWith(',') && group.length >= 3)
    ))) groups.push([w]);
    else group.push(w);
  }
  return groups.map((group, i) => {
    const start = group[0].start;
    const next = groups[i + 1]?.[0].start ?? duration;
    const end = Math.min(next, Math.max(start + 0.3, group.at(-1)!.end + 0.25));
    return {
      text: group.map((w) => w.text).join(' '), start, end,
      words: group.map((w) => ({ ...w, start: w.start - start, end: Math.min(w.end, end) - start })),
    };
  });
}
