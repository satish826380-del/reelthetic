import { captionLines, media } from '../../data/mock';
import { identity } from '../../lib/clips';
import { round } from '../../lib/utils';
import type { Clip, Keyframe, Reference, Transition } from '../../types';

const FOOTAGE = media.filter((m) => m.kind === 'video');
const base = { inPoint: 0, transform: identity, keyframes: [] as Keyframe[], speed: 1, volume: 1 };

/** How each transition moves the first moments of a shot. */
function moves(transition: Transition): Keyframe[] {
  switch (transition) {
    case 'punch':
      return [{ t: 0, value: { ...identity, scale: 1.16 } }, { t: 0.22, value: identity }];
    case 'fade':
      return [{ t: 0, value: { ...identity, opacity: 0.15 } }, { t: 0.55, value: identity }];
    case 'slide':
      return [{ t: 0, value: { ...identity, x: 22 } }, { t: 0.22, value: identity }];
    case 'glitch':
      return [{ t: 0, value: { ...identity, x: -4, scale: 1.05 } }, { t: 0.07, value: { ...identity, x: 4 } }, { t: 0.14, value: identity }];
    default:
      return [];
  }
}

/**
 * The sample footage cut at a reference's pace, with its caption look and its moves.
 * Every place that shows it says it's a sample.
 */
export function sampleCut(ref: Reference, length = 12): Clip[] {
  const shot = 10 / ref.pace;
  const count = Math.ceil(length / shot - 0.01);
  const out: Clip[] = [];
  for (let i = 0; i < count; i++) {
    const m = FOOTAGE[i % FOOTAGE.length];
    const start = round(i * shot, 3);
    const duration = round(Math.min(shot, length - start), 3);
    out.push({
      ...base,
      id: `v${i}`,
      track: 'video',
      name: m.name,
      scene: m.scene,
      start,
      duration,
      inPoint: round((i * 1.7) % Math.max(1, m.duration - duration), 2),
      sourceDuration: m.duration,
      keyframes: moves(ref.style.transition),
    });
  }
  const per = 3;
  captionLines.slice(0, Math.floor(length / per)).forEach((text, i) =>
    out.push({ ...base, id: `t${i}`, track: 'text', name: 'Caption', text, captionStyle: ref.style.captionStyle, start: i * per + 0.25, duration: per - 0.4 }),
  );
  return out;
}

/** Shot lengths in seconds, in order. */
export const shotLengths = (clips: Clip[]) => clips.filter((c) => c.track === 'video').map((c) => c.duration);

export const TRANSITION_NAMES: Record<Transition, string> = {
  cut: 'Straight cuts',
  fade: 'Crossfades',
  dip: 'Dip to black',
  punch: 'Zoom punch-ins',
  slide: 'Slides',
  glitch: 'Glitch cuts',
};
