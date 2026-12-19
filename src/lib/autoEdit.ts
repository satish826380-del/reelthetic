import { captionLines } from '../data/mock';
import type { Clip, MediaItem, Reference } from '../types';
import { end, identity, pushRight } from './clips';
import { clamp, uid } from './utils';

/**
 * The auto-editor. Rules, not a model: it reads the brief (footage, reference,
 * length, options) and lays out a full cut. Swap `autoEdit` for an API call
 * when there is a backend.
 */
export interface Brief {
  footage: MediaItem[];
  music?: MediaItem;
  sfx: MediaItem[];
  reference: Reference | null;
  length: number;
  options: AutoOptions;
}

export interface AutoOptions {
  captions: boolean;
  beats: boolean;
  zooms: boolean;
  sfx: boolean;
}

/** Seconds per shot before the reference has its say. */
const BASE_SHOT = 2;

const BEAT = 0.5;

/** Small seeded generator, so a given seed always makes the same cut. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clipFromMedia(m: MediaItem, start: number, duration: number, inPoint = 0): Clip {
  return {
    id: uid('clip'), track: m.kind, name: m.name, scene: m.scene, videoUrl: m.videoUrl, audioUrl: m.audioUrl, poster: m.poster,
    start, duration, inPoint, sourceDuration: m.duration, transform: identity, keyframes: [], speed: 1, volume: 1,
  };
}

export function captionClip(text: string, style: Clip['captionStyle'], start: number, duration: number): Clip {
  return {
    id: uid('clip'), track: 'text', name: 'Caption', text, captionStyle: style, start, duration, inPoint: 0,
    transform: identity, keyframes: [], speed: 1, volume: 1,
  };
}

export function autoEdit({ footage, music, sfx, reference, length, options }: Brief, seed: number): Clip[] {
  const rng = seeded(seed);
  // Meet halfway between our own rhythm and the reference's.
  const average = Math.sqrt(BASE_SHOT * (reference ? 10 / reference.pace : BASE_SHOT));
  // People talk in their own videos, so those play in order, each from its start, with nothing cut out of a sentence.
  const own = footage.some((m) => m.videoUrl);
  const order = own ? footage : [...footage].sort(() => rng() - 0.5);
  const share = own ? shares(footage, length) : [];
  let turn = 0;
  let used = 0;
  const clips: Clip[] = [];

  let t = 0;
  // Up to 2.5 minutes of footage at about a shot a second.
  for (let i = 0; t < length - 0.05 && i < 600; i++) {
    if (own && share[turn] - used < 0.05) {
      turn++;
      used = 0;
    }
    if (own && turn >= order.length) break;
    const item = order[own ? turn : i % order.length];
    let d = average * (0.75 + rng() * 0.6);
    if (options.beats) d = Math.max(BEAT, Math.round(d / BEAT) * BEAT);
    d = Math.max(0.4, d);
    if (length - t - d < 0.5) d = length - t;
    if (own && share[turn] - used - d < 0.5) d = share[turn] - used;
    d = Math.min(d, item.duration);
    const shot = clipFromMedia(item, t, d, own ? used : rng() * Math.max(0, item.duration - d));
    used += d;
    // Someone talking in one long shot is cut every second or so; a zoom on each of those cuts
    // pulses in and out. Their own videos stay steady; zooms are for footage that changes shot.
    if (options.zooms && !own && d >= 0.9 && rng() < 0.7) {
      shot.keyframes = [
        { t: 0, value: identity },
        { t: d * 0.95, value: { ...identity, scale: 1.12 } },
      ];
    }
    clips.push(shot);
    t += d;
  }
  const total = t;

  if (options.captions) clips.push(...captions(total, reference?.style.captionStyle ?? 'punch', Math.floor(rng() * 3)));
  if (music) clips.push({ ...clipFromMedia(music, 0, Math.min(total, music.duration)), volume: 0.8 });
  if (options.sfx && sfx.length) clips.push(...effects(clips, sfx, total));
  return clips;
}

/** How much of each clip to use, as evenly as their lengths allow. */
function shares(footage: MediaItem[], length: number) {
  const out = footage.map(() => 0);
  let left = length;
  let n = footage.length;
  for (const i of footage.map((_, k) => k).sort((a, b) => footage[a].duration - footage[b].duration)) {
    out[i] = Math.min(footage[i].duration, left / n--);
    left -= out[i];
  }
  return out;
}

export function captions(total: number, style: Clip['captionStyle'], offset = 0): Clip[] {
  const n = Math.max(1, Math.round(total / 4.5));
  const slot = total / n;
  return Array.from({ length: n }, (_, i) =>
    captionClip(captionLines[(i + offset) % captionLines.length], style, slot * i + 0.4, clamp(slot - 0.8, 0.8, 2.6)),
  );
}

/** Sound hits on an evenly spread handful of cuts. */
export function effects(clips: Clip[], sfx: MediaItem[], total: number): Clip[] {
  const cuts = shots(clips).slice(1).map((c) => c.start);
  const want = Math.min(cuts.length, Math.max(2, Math.round(total / 4)));
  const out: Clip[] = [];
  for (let i = 0; i < want; i++) {
    const at = cuts[Math.floor(((i + 0.5) / want) * cuts.length)];
    const item = sfx[i % sfx.length];
    const last = out[out.length - 1];
    if (last && at < end(last)) continue;
    out.push(clipFromMedia(item, at, Math.min(item.duration, total - at)));
  }
  return out;
}

export const shots = (clips: Clip[]) => clips.filter((c) => c.track === 'video').sort((a, b) => a.start - b.start);
export const videoLength = (clips: Clip[]) => shots(clips).reduce((m, c) => Math.max(m, end(c)), 0);

/**
 * Stretch or shrink each shot by `factor` (0 removes it) and carry captions,
 * music and effects along, so everything still lines up.
 */
export function retime(clips: Clip[], factor: (c: Clip) => number): Clip[] {
  const segments: { from: number; len: number; to: number; newLen: number }[] = [];
  const next = new Map<string, Clip>();
  let t = 0;
  for (const c of shots(clips)) {
    const f = factor(c);
    let d = f === 0 ? 0 : Math.max(0.3, c.duration * f);
    // Imported shots must play the same speech after a pace change. Trimming the
    // end of each shot drops syllables, and extending it repeats the next shot.
    let speed = c.speed;
    if (c.videoUrl && d > 0) {
      speed = clamp(c.speed * c.duration / d, 0.25, 4);
      d = c.duration * c.speed / speed;
    } else if (c.sourceDuration !== undefined) d = Math.min(d, (c.sourceDuration - c.inPoint) / speed);
    segments.push({ from: c.start, len: c.duration, to: t, newLen: d });
    if (d > 0)
      next.set(c.id, { ...c, speed, start: t, duration: d, keyframes: c.keyframes.map((k) => ({ ...k, t: (k.t * d) / c.duration })) });
    t += d;
  }
  const total = t;
  const at = (x: number) => {
    for (let i = segments.length - 1; i >= 0; i--) {
      const s = segments[i];
      if (s.from <= x + 1e-6) return s.to + Math.min(1, (x - s.from) / s.len) * s.newLen;
    }
    return 0;
  };
  const rest = clips
    .filter((c) => c.track !== 'video')
    .map((c) => {
      const start = at(c.start);
      const room = c.sourceDuration === undefined ? Infinity : (c.sourceDuration - c.inPoint) / c.speed;
      const span = c.track === 'fx' ? Math.min(c.duration, total - start) : at(end(c)) - start;
      const words = c.words?.map((w) => ({ ...w, start: at(c.start + w.start) - start, end: at(c.start + w.end) - start }));
      return { ...c, words, start, duration: Math.min(span, room) };
    })
    .filter((c) => c.duration > 0.15);
  return pushRight([...next.values(), ...rest], 'fx').filter((c) => c.track !== 'fx' || end(c) <= total + 0.01);
}

/** Same shot lengths, different order. */
export function reorder(clips: Clip[], ids: string[]): Clip[] {
  let t = 0;
  const starts = new Map<string, number>();
  for (const id of ids) {
    const c = clips.find((k) => k.id === id)!;
    starts.set(id, t);
    t += c.duration;
  }
  return clips.map((c) => (starts.has(c.id) ? { ...c, start: starts.get(c.id)! } : c));
}

