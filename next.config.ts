import type { NextConfig } from 'next';

// Cross-origin isolation, for the editor's video workers (SharedArrayBuffer).
const isolated = [
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Embedder-Policy', value: 'credentialless' },
];

const config: NextConfig = {
  // A separate build folder (e.g. for benchmarks) so it doesn't replace a running server's build.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // The floating dev badge would sit on top of the editor's own buttons.
  devIndicators: false,
  // Drives a real browser for motion-graphics rendering; must not be bundled.
  serverExternalPackages: ['playwright-core'],
  // Not on sign-in or the OAuth pages: Claude opens them in a pop-up and waits for it to report back,
  // and a same-origin opener policy cuts the pop-up off from Claude's window.
  headers: async () => [
    { source: '/((?!signin|oauth/).*)', headers: isolated },
    // The style example videos and their still images: phones keep them for a day (and may use a saved copy
    // for a week while fetching a new one), so returning visitors don't download them again.
    { source: '/styles/:file*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] },
  ],
};

export default config;
