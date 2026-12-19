import type { Clip, Keyframe, Transform, Word } from '../types';
import { uid } from './utils.ts';

export const MIN_CLIP = 0.2;
export const end = (c: Clip) => c.start + c.duration;
// Edits replace the clip array. Reuse timing data across frames of the same snapshot.
const durations = new WeakMap<Clip[], number>();
export function totalDuration(clips: Clip[]) {
  const cached = durations.get(clips);
  if (cached !== undefined) return cached;
  const duration = clips.reduce((m, c) => Math.max(m, end(c)), 0);
  durations.set(clips, duration);
  return duration;
}

/** Index long timelines once. Prefix maxima keep overlapping clips visible during edits. */
const indexes = new WeakMap<Clip[], { clip: Clip; order: number; until: number }[]>();
export function clipsBetween(clips: Clip[], from: number, to: number) {
  if (clips.length < 80) return clips.filter((c) => c.start <= to && end(c) > from);
  let index = indexes.get(clips);
  if (!index) {
    index = clips.map((clip, order) => ({ clip, order, until: end(clip) })).sort((a, b) => a.clip.start - b.clip.start);
    for (let i = 1; i < index.length; i++) index[i].until = Math.max(index[i].until, index[i - 1].until);
    indexes.set(clips, index);
  }
  let lo = 0, hi = index.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (index[mid].until <= from) lo = mid + 1;
    else hi = mid;
  }
  const hits = [];
  for (let i = lo; i < index.length && index[i].clip.start <= to; i++) {
    if (end(index[i].clip) > from) hits.push(index[i]);
  }
  return hits.sort((a, b) => a.order - b.order).map((entry) => entry.clip);
}
export const identity: Transform = { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1 };

/** Closest start time at which `clip` overlaps nothing on its track. */
export function nearestFree(clips: Clip[], clip: Clip): number {
  const others = clips.filter((c) => c.track === clip.track && c.id !== clip.id);
  const free = (s: number) =>
    s >= 0 && others.every((o) => s + clip.duration <= o.start + 1e-4 || s >= end(o) - 1e-4);
  const options = [Math.max(0, clip.start), 0, ...others.flatMap((o) => [end(o), o.start - clip.duration])].filter(free);
  return options.reduce((best, s) => (Math.abs(s - clip.start) < Math.abs(best - clip.start) ? s : best), options[0]);
}

/** Magnetic mode: video clips sit end to end from zero, in order of their centres. */
export function packVideo(clips: Clip[]): Clip[] {
  const starts = new Map<string, number>();
  let t = 0;
  clips
    .filter((c) => c.track === 'video')
    .sort((a, b) => a.start + a.duration / 2 - (b.start + b.duration / 2))
    .forEach((c) => {
      starts.set(c.id, t);
      t += c.duration;
    });
  return clips.map((c) => (starts.has(c.id) ? { ...c, start: starts.get(c.id)! } : c));
}

/** Put one clip somewhere legal after a gesture. */
export function settle(clips: Clip[], id: string, magnetic: boolean): Clip[] {
  const clip = clips.find((c) => c.id === id);
  if (!clip) return clips;
  if (magnetic && clip.track === 'video') return packVideo(clips);
  const start = nearestFree(clips, clip);
  return clips.map((c) => (c.id === id ? { ...c, start } : c));
}

/** Push later clips right so nothing on the track overlaps. */
export function pushRight(clips: Clip[], track: Clip['track']): Clip[] {
  const starts = new Map<string, number>();
  let t = 0;
  clips
    .filter((c) => c.track === track)
    .sort((a, b) => a.start - b.start)
    .forEach((c) => {
      const s = Math.max(c.start, t);
      starts.set(c.id, s);
      t = s + c.duration;
    });
  return clips.map((c) => (starts.has(c.id) ? { ...c, start: starts.get(c.id)! } : c));
}

/** Transform at `local` seconds into the clip, eased between keyframes. */
export function transformAt(clip: Clip, local: number): Transform {
  if (!clip.keyframes.length) return clip.transform;
  const kfs = [...clip.keyframes].sort((a, b) => a.t - b.t);
  const next = kfs.findIndex((k) => k.t >= local);
  if (next === -1) return kfs[kfs.length - 1].value;
  if (next === 0) return kfs[0].value;
  const a = kfs[next - 1];
  const b = kfs[next];
  const p = (local - a.t) / Math.max(1e-6, b.t - a.t);
  const e = p * p * (3 - 2 * p);
  const mix = (k: keyof Transform) => a.value[k] + (b.value[k] - a.value[k]) * e;
  return { x: mix('x'), y: mix('y'), scale: mix('scale'), rotation: mix('rotation'), opacity: mix('opacity') };
}

export const KF_SNAP = 0.06;
export const keyframeNear = (clip: Clip, local: number) =>
  clip.keyframes.find((k) => Math.abs(k.t - local) <= KF_SNAP);

export function upsertKeyframe(clip: Clip, local: number, value: Transform): Keyframe[] {
  const hit = keyframeNear(clip, local);
  return hit
    ? clip.keyframes.map((k) => (k === hit ? { ...k, value } : k))
    : [...clip.keyframes, { t: local, value }].sort((a, b) => a.t - b.t);
}

export function splitClip(clip: Clip, at: number, rightId: string): [Clip, Clip] {
  const local = at - clip.start;
  const before = clip.keyframes.filter((k) => k.t < local);
  const after = clip.keyframes.filter((k) => k.t >= local).map((k) => ({ ...k, t: k.t - local }));
  const here = transformAt(clip, local);
  // A transcribed caption hands each half the words said in it.
  const left: Word[] = [];
  const right: Word[] = [];
  for (const w of clip.words ?? []) {
    if ((w.start + w.end) / 2 < local) left.push({ ...w, end: Math.min(local, w.end) });
    else right.push({ ...w, start: Math.max(0, w.start - local), end: w.end - local });
  }
  const said = (words: Word[]) => clip.words?.length ? { words, text: words.map((w) => w.text).join(' ') } : {};
  const spans = before.length > 0 && after.length > 0;
  return [
    {
      ...clip,
      ...said(left),
      duration: local,
      keyframes: spans ? [...before, { t: local, value: here }] : before,
      transform: before.length ? clip.transform : here,
    },
    {
      ...clip,
      ...said(right),
      id: rightId,
      start: at,
      duration: clip.duration - local,
      inPoint: clip.inPoint + local * clip.speed,
      keyframes: spans && after[0].t > 0 ? [{ t: 0, value: here }, ...after] : after,
      transform: after.length ? clip.transform : here,
    },
  ];
}

const EPS = 1e-6;
const nonempty = (c: Clip) => c.track !== 'text' || c.words?.length !== 0;

/** Split the picture and the timed caption under the cut in one undo step. */
export function splitVideo(clips: Clip[], id: string, at: number, rightId: string, linkText: boolean) {
  return clips.flatMap((c) => {
    if (c.id === id) return splitClip(c, at, rightId);
    if (!linkText || c.track !== 'text' || !c.words?.length || c.start >= at - EPS || end(c) <= at + EPS) return [c];
    return splitClip(c, at, uid('clip')).filter(nonempty);
  });
}

/** Cut a time interval, retaining source offsets, word timing and keyframes on both sides. */
export function cutTimeline(clips: Clip[], from: number, to: number, ripple: boolean, locked: Clip['track'][] = []): Clip[] {
  if (!(to > from + EPS)) return clips;
  const shift = ripple ? to - from : 0;
  return clips.flatMap((c) => {
    if (locked.includes(c.track) || (!ripple && c.track !== 'text' && c.track !== 'video') || end(c) <= from + EPS) return [c];
    if (c.start >= to - EPS) return shift ? [{ ...c, start: Math.max(0, c.start - shift) }] : [c];
    const kept: Clip[] = [];
    if (c.start < from - EPS) kept.push(splitClip(c, from, '')[0]);
    if (end(c) > to + EPS) {
      const right = splitClip(c, to, kept.length ? uid('clip') : c.id)[1];
      kept.push({ ...right, start: to - shift });
    }
    return kept.filter(nonempty);
  });
}

