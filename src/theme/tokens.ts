/**
 * Single source of truth for the theme. Tailwind reads this file, and so does
 * the handful of code that needs raw values (track colours, waveforms).
 *
 * Near-black ground, cards that lift slightly off it, and one glossy electric blue
 * for the main action.
 */
export const colors = {
  bg: '#0A0A0A',
  panel: '#151516',
  card: '#111112',
  'card-hi': '#1B1B1D',
  well: '#070707',
  raised: 'rgba(255,255,255,0.06)',
  hover: 'rgba(255,255,255,0.11)',
  line: 'rgba(255,255,255,0.08)',
  muted: '#76767B',
  secondary: '#B5B5BA',
  primary: '#F7F7F8',
  accent: '#0A9DFF',
  'accent-hover': '#3DB3FF',
  'accent-deep': '#00335B',
  'accent-ink': '#FFFFFF',
  haze: '#DDE3FF',
  'haze-deep': '#B7C3FF',
  ink: '#101014',
} as const;

/** Track colours. Timeline only. */
export const trackColors = {
  video: '#4C8DFF',
  text: '#F5B83D',
  audio: '#34C27F',
  fx: '#FF7A59',
} as const;

export const radii = { button: '12px', card: '16px', panel: '24px' } as const;

export const sizes = {
  topbar: 56,
  sidebar: 316,
  inspector: 316,
  rail: 56,
  timeline: 224,
  trackHeader: 98,
  ruler: 24,
} as const;
