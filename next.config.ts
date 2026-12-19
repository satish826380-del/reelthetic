import type { NextConfig } from 'next';

// Lets the speech models use every processor core (threads need a cross-origin isolated page).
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
  headers: async () => [{ source: '/((?!signin|oauth/).*)', headers: isolated }],
  // Node-only parts of transformers.js; the browser build never uses them.
  turbopack: { resolveAlias: { sharp: { browser: './scripts/empty.js' }, 'onnxruntime-node': { browser: './scripts/empty.js' } } },
};

export default config;
