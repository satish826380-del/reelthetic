/**
 * Checks a timeline the way an editor would before saving it: the schema, ids, overlaps, text inside the
 * safe zone and, above all, that captions only use words that were actually said, in the order they were said.
 * Pure: the caller passes in what it knows about the project.
 */
import { parseTimeline, shotTimes, timelineDuration, type Timeline } from '../../src/lib/timeline/schema.ts';

export interface ValidationContext {
  /** Ids that exist: the project's media and the sound library. */
  mediaIds: Set<string>;
  sfxIds: Set<string>;
  /** Word-level transcript per media id (missing = not transcribed yet). */
  transcripts: Map<string, { word: string; start: number; end: number }[]>;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  duration_s: number | null;
  timeline: Timeline | null;
}

/** The vertical safe zone for text, as fractions of frame height (8%–80%). */
export const SAFE_TOP = 0.08;
export const SAFE_BOTTOM = 0.8;

/** Element types whose text is speech shown on screen. */
const SPOKEN = new Set(['caption']);
/** Element types that lift single words out of the speech. */
const LIFTED = new Set(['keyword', 'depth_text', 'neon_word']);

/** Lowercase words without punctuation; keeps letters of any script, digits and apostrophes inside words. */
export function tokens(text: string) {
  return text
    .toLowerCase()
    .normalize('NFC')
    .replace(/[*_~`"“”‘’]/g, (c) => (c === '’' || c === '‘' ? "'" : ' '))
    .split(/[^\p{L}\p{M}\p{N}']+/u)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean);
}

const round = (n: number) => Math.round(n * 1000) / 1000;

/** Source ranges (per media) that an output-time window [a, b] shows. */
function sourceRanges(t: Timeline, a: number, b: number) {
  const out: { media: string; from: number; to: number }[] = [];
  for (const { shot, start, end } of shotTimes(t)) {
    const lo = Math.max(a, start);
    const hi = Math.min(b, end);
    if (hi <= lo) continue;
    out.push({ media: shot.media_id ?? t.source.media_id, from: shot.src_in + (lo - start), to: shot.src_in + (hi - start) });
  }
  return out;
}

/** True if `want` appears in `have` in order (other words may sit between). */
function inOrder(want: string[], have: string[]) {
  let i = 0;
  for (const w of have) if (i < want.length && w === want[i]) i++;
  return i === want.length;
}

function overlaps<T>(items: T[], span: (x: T) => [number, number], label: (x: T) => string, what: string, errors: string[]) {
  const sorted = [...items].sort((x, y) => span(x)[0] - span(y)[0]);
  for (let i = 1; i < sorted.length; i++) {
    const [, prevEnd] = span(sorted[i - 1]);
    const [start] = span(sorted[i]);
    if (start < prevEnd - 0.001) errors.push(`${what} ${label(sorted[i - 1])} and ${label(sorted[i])} overlap (${round(start)}s < ${round(prevEnd)}s).`);
  }
}

/** A fraction of frame height from an element's props, if it says where it sits. */
function yOf(props: Record<string, unknown>, key: string) {
  const v = props[key];
  if (typeof v !== 'number' || !Number.isFinite(v)) return null;
  return v > 1 ? v / 100 : v; // accept 0..1 or percent
}

export function validateTimeline(input: unknown, ctx: ValidationContext): ValidationResult {
  const parsed = parseTimeline(input);
  if (!parsed.ok) return { ok: false, errors: parsed.errors, warnings: [], duration_s: null, timeline: null };
  const t = parsed.timeline;
  const errors: string[] = [];
  const warnings: string[] = [];
  const duration = timelineDuration(t);

  // Ids.
  if (!ctx.mediaIds.has(t.source.media_id)) errors.push(`source.media_id: no video "${t.source.media_id}" in this project.`);
  t.shots.forEach((s, i) => s.media_id && !ctx.mediaIds.has(s.media_id) && errors.push(`shots.${i}.media_id: no video "${s.media_id}" in this project.`));
  t.sfx.forEach((c, i) => !ctx.sfxIds.has(c.sfx_id) && errors.push(`sfx.${i}.sfx_id: no sound "${c.sfx_id}" (see list_sfx).`));
  const ids = new Map<string, number>();
  [...t.shots.map((s) => s.id), ...t.elements.map((e) => e.id)].forEach((id) => ids.set(id, (ids.get(id) ?? 0) + 1));
  for (const [id, n] of ids) if (n > 1) errors.push(`id "${id}" is used ${n} times; shot and element ids must be unique.`);

  // Times inside the edit.
  t.elements.forEach((e) => e.end > duration + 0.001 && errors.push(`element ${e.id} ends at ${e.end}s, after the edit ends (${round(duration)}s).`));
  t.transitions.forEach((x, i) => (x.at <= 0 || x.at >= duration) && errors.push(`transitions.${i} at ${x.at}s is outside the edit (0–${round(duration)}s).`));
  t.sfx.forEach((c, i) => c.t >= duration && errors.push(`sfx.${i} at ${c.t}s is after the edit ends.`));

  // Overlaps: captions with captions, behind-the-person words with each other, transitions with transitions.
  overlaps(t.elements.filter((e) => e.type === 'caption'), (e) => [e.start, e.end], (e) => e.id, 'Captions', errors);
  overlaps(t.elements.filter((e) => e.layer === 'behind_person'), (e) => [e.start, e.end], (e) => e.id, 'Behind-the-person elements', errors);
  overlaps(t.transitions, (x) => [x.at - x.duration / 2, x.at + x.duration / 2], (x) => `${x.type}@${x.at}s`, 'Transitions', errors);

  // Transitions belong on cuts.
  const cuts = shotTimes(t).slice(1).map((s) => s.start);
  t.transitions.forEach((x, i) => {
    if (!cuts.some((c) => Math.abs(c - x.at) <= 0.05)) warnings.push(`transitions.${i} (${x.type}) at ${x.at}s is not on a cut; cuts are at ${cuts.map(round).join(', ') || 'none'}.`);
  });

  // Safe zone (8%–80% of the height) for any element that says where it sits.
  for (const e of t.elements) {
    const top = yOf(e.props, 'y') ?? yOf(e.props, 'top');
    if (top === null) continue;
    const h = yOf(e.props, 'height') ?? 0;
    if (top < SAFE_TOP || top + h > SAFE_BOTTOM) errors.push(`element ${e.id}: text at ${Math.round(top * 100)}%–${Math.round((top + h) * 100)}% of the height is outside the safe zone (8%–80%).`);
  }

  // Words: captions only say what was said, in order, where it was said; lifted words must have been said.
  const allWords = new Set<string>();
  for (const words of ctx.transcripts.values()) for (const w of words) for (const tk of tokens(w.word)) allWords.add(tk);
  const needed = new Set([t.source.media_id, ...t.shots.map((s) => s.media_id).filter((x): x is string => !!x)]);
  const missing = [...needed].filter((m) => !ctx.transcripts.get(m)?.length);
  if (missing.length) warnings.push(`No transcript yet for ${missing.join(', ')}; caption words could not be checked against speech.`);
  for (const e of t.elements) {
    const said = tokens(e.text);
    if (!said.length) continue;
    if (SPOKEN.has(e.type)) {
      const here: string[] = [];
      let checked = false;
      for (const r of sourceRanges(t, e.start, e.end)) {
        const words = ctx.transcripts.get(r.media);
        if (!words?.length) continue;
        checked = true;
        for (const w of words) if (w.end >= r.from - 0.6 && w.start <= r.to + 0.6) here.push(...tokens(w.word));
      }
      if (!checked) continue;
      const unknown = said.filter((w) => !allWords.has(w));
      if (unknown.length) errors.push(`caption ${e.id}: "${unknown.join(' ')}" is not in the transcript. Captions may only use words that were said.`);
      else if (!inOrder(said, here)) errors.push(`caption ${e.id}: "${e.text}" doesn't match what is said at ${round(e.start)}–${round(e.end)}s (words missing there, or out of order).`);
    } else if (LIFTED.has(e.type) && allWords.size) {
      const unknown = said.filter((w) => !allWords.has(w));
      if (unknown.length) errors.push(`${e.type} ${e.id}: "${unknown.join(' ')}" is not in the transcript.`);
    }
  }

  return { ok: errors.length === 0, errors, warnings, duration_s: round(duration), timeline: t };
}
