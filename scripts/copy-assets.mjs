// Copies runtime files that packages load by URL into public/, so they're served as they are.
// Runs before `dev` and `build`; the copies are git-ignored and always match the installed version.
import { cpSync, mkdirSync } from 'node:fs';

mkdirSync('public/mediapipe', { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'])
  cpSync(`node_modules/@mediapipe/tasks-vision/wasm/${f}`, `public/mediapipe/${f}`);
