import type { NextConfig } from 'next';

const dev = process.env.NODE_ENV === 'development';
const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin : '';

/**
 * What a page may load and where it may send things: this site, and Supabase for the session. Scripts allow
 * 'unsafe-inline' because Next.js writes inline ones; doing without it needs every page rendered per visit.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  `connect-src 'self' blob: ${supabase}${dev ? ' ws:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

/** On every reply: no guessing file types, no being framed by other sites, no telling them which page you were on. */
const safe = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()' },
];

const config: NextConfig = {
  // A separate build folder (e.g. for benchmarks) so it doesn't replace a running server's build.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  devIndicators: false,
  poweredByHeader: false,
  headers: async () => [
    { source: '/:path*', headers: safe },
    // The consent page sets its own, stricter policy, which must also allow going back to Claude.
    { source: '/((?!oauth/).*)', headers: [{ key: 'Content-Security-Policy', value: csp }] },
    // Not on sign-in, sign-up or the consent page: Claude opens them in a pop-up and waits for it to report
    // back, and a same-origin opener policy cuts the pop-up off from Claude's window.
    { source: '/((?!signin|signup|oauth/).*)', headers: [{ key: 'Cross-Origin-Opener-Policy', value: 'same-origin' }] },
    // The example videos, their still images and the sounds: phones keep them for a day (and may use a saved copy
    // for a week while fetching a new one), so returning visitors don't download them again.
    { source: '/:folder(styles|guide|sfx)/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
  ],
};

export default config;
