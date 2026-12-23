/**
 * Single source of truth for the theme. Tailwind reads this file.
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
  ink: '#101014',
  /** Premium styles only: badges, unlock buttons and their prices. */
  gold: '#F5C451',
} as const;

export const radii = { button: '12px', card: '16px', panel: '24px' } as const;
