/**
 * Films guide.html into public/guide/connect-{laptop,phone}.mp4 with a still image for each.
 * Needs Chrome and ffmpeg on this computer. Run it again if the site's address changes:
 *   node scripts/connect-guide/render.mjs https://your-address
 * Add --stills <folder> to save a few single frames instead, for a quick look.
 */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = join(here, '../../public/guide');
const origin = process.argv.slice(2).find((a) => a.startsWith('https://')) ?? 'https://reelthetic.vercel.app';
const stills = process.argv.includes('--stills') ? process.argv[process.argv.indexOf('--stills') + 1] : null;
const FPS = 20;
const DEVICES = {
  laptop: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 400, height: 860 }, deviceScaleFactor: 1.5 },
};

await mkdir(stills ?? out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });

async function film(device) {
  const page = await browser.newPage(DEVICES[device]);
  const url = pathToFileURL(join(here, 'guide.html'));
  url.search = new URLSearchParams({ device, origin }).toString();
  await page.goto(url.href);
  await page.evaluate(() => document.fonts.ready);
  const shot = async (t, options) => {
    await page.evaluate((s) => window.seek(s), t);
    return page.screenshot({ type: 'jpeg', quality: 95, ...options });
  };
  if (stills) {
    for (const t of [2.1, 7.6, 11, 14.5, 17.7, 20.8, 23, 31, 36.4]) await shot(t, { path: join(stills, `${device}-${t}.jpg`) });
    return;
  }
  await shot(1.2, { path: join(out, `connect-${device}.jpg`), quality: 85 });
  const ffmpeg = spawn(
    'ffmpeg',
    ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-', '-c:v', 'libx264', '-crf', '23', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, `connect-${device}.mp4`)],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const closed = once(ffmpeg, 'close');
  const frames = Math.round((await page.evaluate(() => window.DURATION)) * FPS);
  for (let i = 0; i < frames; i++) if (!ffmpeg.stdin.write(await shot(i / FPS))) await once(ffmpeg.stdin, 'drain');
  ffmpeg.stdin.end();
  const [code] = await closed;
  if (code) throw new Error(`ffmpeg failed for ${device} (${code})`);
  console.log(`${device}: ${frames} frames`);
}

try {
  await Promise.all(Object.keys(DEVICES).map(film));
} finally {
  await browser.close();
}
