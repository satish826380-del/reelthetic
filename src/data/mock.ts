import { identity } from '../lib/clips';
import type { Clip, MediaItem, Reference, Track } from '../types';

export const PROJECT_NAME = 'Night drive to the coast';

export const tracks: Track[] = [
  { id: 'text', name: 'Captions', muted: false, locked: false, hidden: false },
  { id: 'video', name: 'Video', muted: false, locked: false, hidden: false },
  { id: 'audio', name: 'Music', muted: false, locked: false, hidden: false },
  { id: 'fx', name: 'SFX', muted: false, locked: false, hidden: false },
];

export const media: MediaItem[] = [
  { id: 'm-skyline', kind: 'video', name: 'City, 4am', duration: 12, scene: 'skyline' },
  { id: 'm-driver', kind: 'video', name: 'Behind the wheel', duration: 9, scene: 'driver' },
  { id: 'm-tunnel', kind: 'video', name: 'Tunnel push', duration: 15, scene: 'tunnel' },
  { id: 'm-road', kind: 'video', name: 'Coast road', duration: 22, scene: 'road' },
  { id: 'm-waves', kind: 'video', name: 'First light', duration: 18, scene: 'waves' },
  { id: 'a-lowtide', kind: 'audio', name: 'Low Tide', duration: 94 },
  { id: 'a-halogen', kind: 'audio', name: 'Halogen', duration: 128 },
  { id: 'a-slowroads', kind: 'audio', name: 'Slow Roads', duration: 76 },
  { id: 's-riser', kind: 'fx', name: 'Riser', duration: 1.4 },
  { id: 's-whoosh', kind: 'fx', name: 'Whoosh', duration: 0.8 },
  { id: 's-impact', kind: 'fx', name: 'Impact', duration: 1 },
  { id: 's-surf', kind: 'fx', name: 'Surf', duration: 2.6 },
  { id: 's-shutter', kind: 'fx', name: 'Shutter', duration: 0.4 },
];

const base = {
  inPoint: 0,
  transform: identity,
  keyframes: [],
  speed: 1,
  volume: 1,
};

export const clips: Clip[] = [
  // Video
  { ...base, id: 'v1', track: 'video', name: 'City, 4am', scene: 'skyline', start: 0, duration: 3.2, sourceDuration: 12 },
  {
    ...base, id: 'v2', track: 'video', name: 'Behind the wheel', scene: 'driver', start: 3.2, duration: 2.8, inPoint: 1, sourceDuration: 9,
    keyframes: [
      { t: 0.3, value: identity },
      { t: 2.5, value: { ...identity, scale: 1.18, x: -2 } },
    ],
  },
  { ...base, id: 'v3', track: 'video', name: 'Tunnel push', scene: 'tunnel', start: 6, duration: 3.4, sourceDuration: 15 },
  { ...base, id: 'v4', track: 'video', name: 'Coast road', scene: 'road', start: 9.4, duration: 4.2, inPoint: 2, sourceDuration: 22 },
  { ...base, id: 'v5', track: 'video', name: 'First light', scene: 'waves', start: 13.6, duration: 4.4, sourceDuration: 18 },
  // Captions
  { ...base, id: 't1', track: 'text', name: 'Caption', text: 'Leave before the city wakes', captionStyle: 'hook', start: 0.6, duration: 2.5, transform: identity },
  { ...base, id: 't2', track: 'text', name: 'Caption', text: 'No *map*. No plan.', captionStyle: 'punch', start: 6.3, duration: 2.8, transform: identity },
  { ...base, id: 't3', track: 'text', name: 'Caption', text: 'Just the coast', captionStyle: 'sandwich', start: 14.2, duration: 3.2, transform: identity },
  // Music
  { ...base, id: 'a1', track: 'audio', name: 'Low Tide', start: 0, duration: 18, sourceDuration: 94, volume: 0.8, keyframes: [] },
  // SFX
  { ...base, id: 'f1', track: 'fx', name: 'Riser', start: 1.8, duration: 1.4, sourceDuration: 1.4 },
  { ...base, id: 'f2', track: 'fx', name: 'Whoosh', start: 5.6, duration: 0.8, sourceDuration: 0.8 },
  { ...base, id: 'f3', track: 'fx', name: 'Impact', start: 9.4, duration: 1, sourceDuration: 1 },
  { ...base, id: 'f4', track: 'fx', name: 'Surf', start: 13.6, duration: 2.6, sourceDuration: 2.6 },
];

export const references: Reference[] = [
  {
    id: 'r1', title: 'Tokyo in twenty', handle: '@kaito.frames', duration: 21,
    tags: ['Fast cuts', 'Zoom punch-ins', 'Glitch'], pace: 14,
    mood: ['#080808', '#1C1C1C', '#4A4A4A', '#9E9E9E', '#F2F2F2'],
    scenes: ['skyline', 'tunnel', 'type', 'gauge', 'road'],
    style: { captionStyle: 'punch', transition: 'punch' },
  },
  {
    id: 'r2', title: 'Say it louder', handle: '@studio.nonna', duration: 15,
    tags: ['One-word captions', 'Fast cuts'], pace: 9,
    mood: ['#0A0A0A', '#141414', '#8A8A8A', '#D6D6D6', '#F0F0F0'],
    scenes: ['type', 'driver', 'vinyl'],
    style: { captionStyle: 'oneword', transition: 'slide' },
  },
  {
    id: 'r3', title: 'Slow water', handle: '@marlowe.films', duration: 38,
    tags: ['Long takes', 'Crossfades'], pace: 3,
    mood: ['#2C2C2C', '#5A5A5A', '#808080', '#A8A8A8', '#CECECE'],
    scenes: ['waves', 'road'],
    style: { captionStyle: 'subtitle', transition: 'fade' },
  },
  {
    id: 'r4', title: 'Side B, 3am', handle: '@tape.archive', duration: 27,
    tags: ['Glitch', 'Glass captions'], pace: 6,
    mood: ['#0E0E0E', '#262626', '#3C3C3C', '#787878', '#C4C4C4'],
    scenes: ['vinyl', 'gauge', 'skyline'],
    style: { captionStyle: 'pill', transition: 'glitch' },
  },
];

/** What the auto-editor writes on screen, in order. */
export const captionLines = [
  'Leave before the city wakes',
  'No map. No plan.',
  'Windows down, music up',
  'Nobody else out here',
  'Just the coast',
  'Worth every mile',
];
