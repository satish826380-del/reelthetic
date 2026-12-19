import type { Config } from 'tailwindcss';
import { colors, radii, sizes, trackColors } from './src/theme/tokens';

export default {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { ...colors, track: trackColors },
      borderRadius: radii,
      spacing: {
        topbar: `${sizes.topbar}px`,
        sidebar: `${sizes.sidebar}px`,
        inspector: `${sizes.inspector}px`,
        rail: `${sizes.rail}px`,
      },
      fontFamily: {
        sans: ['"Geist Variable"', 'system-ui', 'sans-serif'],
        serif: ['"Playfair Display Variable"', 'Georgia', 'serif'],
      },
      fontSize: {
        '2xs': ['11px', '16px'],
        ui: ['12.5px', '17px'],
        body: ['13.5px', '19px'],
      },
      letterSpacing: { heading: '-0.02em', hero: '-0.05em', serif: '-0.03em' },
      boxShadow: {
        inset: 'inset 0 1px 0 rgba(255,255,255,0.05)',
        well: 'inset 0 1px 2px rgba(0,0,0,0.45)',
        float: '0 18px 44px -12px rgba(0,0,0,0.7), 0 0 0 1px rgba(255,255,255,0.08)',
        rim: 'inset 0 1px 0 rgba(255,255,255,0.07), inset 0 0 0 1px rgba(255,255,255,0.06)',
      },
      transitionDuration: { DEFAULT: '160ms' },
      transitionTimingFunction: { DEFAULT: 'cubic-bezier(0.2, 0, 0, 1)', out: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    },
  },
  plugins: [],
} satisfies Config;
