import type { Clip } from '../types';

export const MOTION_STYLES = {
  orbit: 'Neon orbit',
  kinetic: 'Kinetic tape',
  luxury_dark: 'Liquid gold',
  retro_vhs: 'Retro VHS',
  bold: 'Bold creator',
  minimal: 'Minimal',
  red_podcast: 'Red podcast',
  electric_blue: 'Electric blue',
  cinematic_doc: 'Cinematic doc',
  editorial_serif: 'Editorial serif',
  echo_type: 'Echo type',
  pastel_pop: 'Pastel pop',
  saas_ui: 'SaaS UI',
  realtor_hud: 'Realtor HUD',
  retro_print: 'Retro print',
  mono_editorial: 'Mono editorial',
} as const;

export type MotionStyle = keyof typeof MOTION_STYLES;
export const isMotionStyle = (id: string): id is MotionStyle => Object.hasOwn(MOTION_STYLES, id);

export interface Moment { start: number; end: number }

export function activeMotion(shot: Clip | undefined, now: number) {
  if (!shot?.motion || now < shot.start || now >= shot.start + shot.duration) return false;
  const source = shot.inPoint + (now - shot.start) * shot.speed;
  return shot.motion.moments.some(({ start, end }) => source >= start && source < end);
}

export function overlapsHighlight(clip: Clip, moment: Moment) {
  return moment.start < clip.inPoint + clip.duration * clip.speed && moment.end > clip.inPoint;
}

/** Aim for the settled part of a highlight, even if the source spans several shots. */
export function highlightPreview(shots: Clip[], moments: Moment[]) {
  let fallback: number | undefined;
  for (const shot of shots) {
    for (const moment of moments) {
      if (!overlapsHighlight(shot, moment)) continue;
      const from = Math.max(moment.start, shot.inPoint);
      const to = Math.min(moment.end, shot.inPoint + shot.duration * shot.speed);
      const target = moment.start + (moment.end - moment.start) * 0.6;
      const projectTime = (sourceTime: number) => shot.start + (sourceTime - shot.inPoint) / shot.speed;
      if (target >= from && target < to) return projectTime(target);
      fallback ??= projectTime((from + to) / 2);
    }
  }
  return fallback;
}
