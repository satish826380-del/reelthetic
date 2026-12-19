// Editor performance benchmark: drives a production build in headless Chrome and prints frame and
// main-thread numbers for playback, playback with a depth caption, seeking and scrubbing.
//   npm run build && npm start   (or any port)
//   node scripts/bench-editor.mjs http://localhost:5173 path/to/video.mp4
import { chromium } from 'playwright-core';

const [base = 'http://localhost:5173', video] = process.argv.slice(2);
if (!video) throw new Error('usage: node scripts/bench-editor.mjs <base-url> <video.mp4>');
const chrome = process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
await page.goto(`${base}/`);
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('reelthetic:user', JSON.stringify({ name: 'Bench', email: 'bench@reelthetic.test' }));
  localStorage.setItem('reelthetic:tour-done', '1');
  return new Promise((r) => { const q = indexedDB.deleteDatabase('reelthetic'); q.onsuccess = q.onerror = q.onblocked = () => r(); });
});
await page.goto(`${base}/app`);
await page.locator('input[type=file]').first().setInputFiles(video);
await page.waitForFunction(() => [...document.querySelectorAll('[data-reel-screen] video')].some((v) => v.readyState >= 2), null, { timeout: 30000 });
// Give the proxy (if this build makes one) time to finish.
const proxyWait = Date.now();
await page.waitForFunction(() => ![...document.querySelectorAll('[role=status]')].some((e) => /Optimising/.test(e.textContent)), null, { timeout: 400000 }).catch(() => {});
// Let autosave, filmstrips and waveforms finish, so they don't land in the measurements.
await page.waitForTimeout(Number(process.env.SETTLE ?? 8000));
const proxySeconds = (Date.now() - proxyWait) / 1000;
await page.getByRole('radio', { name: 'Fine-tune' }).click().catch(() => page.getByText('Fine-tune').click());
await page.waitForTimeout(800);

await page.evaluate(() => {
  window.__bench = async (ms) => {
    const gaps = []; let last = performance.now(); let long = 0, longMs = 0, muts = 0;
    const po = new PerformanceObserver((l) => l.getEntries().forEach((e) => { long++; longMs += e.duration; }));
    po.observe({ type: 'longtask' });
    const mo = new MutationObserver((r) => { muts += r.length; });
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
    let seeks = 0; const vids = [...document.querySelectorAll('[data-reel-screen] video')];
    const onSeek = () => seeks++; vids.forEach((v) => v.addEventListener('seeking', onSeek));
    const q0 = vids.map((v) => v.getVideoPlaybackQuality());
    document.querySelector('button[aria-label="Play"]')?.click();
    await new Promise((res) => { const t0 = performance.now(); requestAnimationFrame(function f(n) { gaps.push(n - last); last = n; if (n - t0 < ms) requestAnimationFrame(f); else res(); }); });
    po.disconnect(); mo.disconnect();
    vids.forEach((v) => v.removeEventListener('seeking', onSeek));
    const q1 = vids.map((v) => v.getVideoPlaybackQuality());
    const decoded = q1.reduce((n, q, i) => n + q.totalVideoFrames - q0[i].totalVideoFrames, 0);
    const dropped = q1.reduce((n, q, i) => n + q.droppedVideoFrames - q0[i].droppedVideoFrames, 0);
    document.querySelector('button[aria-label="Pause"]')?.click();
    gaps.shift(); gaps.sort((a, b) => a - b);
    const p = (x) => +gaps[Math.min(gaps.length - 1, Math.floor(gaps.length * x))].toFixed(1);
    return { fps: +(gaps.length / (ms / 1000)).toFixed(1), p50: p(0.5), p95: p(0.95), max: +gaps.at(-1).toFixed(1), janky: gaps.filter((g) => g > 25).length, longTasks: long, longTaskMs: Math.round(longMs), domMutationsPerSec: Math.round(muts / (ms / 1000)), seeks, decoded, dropped, players: vids.length };
  };
});
const seekStart = async () => {
  await page.evaluate(() => document.querySelector('button[aria-label="Pause"]')?.click());
  // Back to 0 with the playhead slider, as a user would with the keyboard (10 frames a press).
  await page.locator('[aria-label="Playhead"]').first().focus();
  for (let i = 0; i < 50; i++) await page.keyboard.press('Shift+ArrowLeft');
  await page.waitForTimeout(400);
};

/** Runs `fn` under a Chrome trace and sums the renderer main thread's work. */
async function traced(fn) {
  await browser.startTracing(page, { categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline', 'toplevel'] });
  const t0 = Date.now();
  const result = await fn();
  const seconds = (Date.now() - t0) / 1000;
  const ev = JSON.parse((await browser.stopTracing()).toString()).traceEvents;
  const main = ev.find((e) => e.name === 'thread_name' && e.args?.name === 'CrRendererMain' && ev.some((x) => x.pid === e.pid && x.tid === e.tid && x.name === 'FireAnimationFrame'));
  const on = ev.filter((e) => main && e.pid === main.pid && e.tid === main.tid && e.ph === 'X' && e.dur);
  const sum = (name) => on.filter((e) => e.name === name).reduce((n, e) => n + e.dur / 1000, 0);
  const count = (name) => on.filter((e) => e.name === name).length;
  const frames = Math.max(1, count('WebFrameWidgetImpl::BeginMainFrame'));
  // Top-level tasks only (RunTask not nested inside another RunTask is close enough: tasks don't nest).
  const busy = sum('ThreadControllerImpl::RunTask');
  return {
    ...result,
    mainThreadMsPerSec: +(busy / seconds).toFixed(1),
    mainThreadMsPerFrame: +(busy / frames).toFixed(2),
    scriptMsPerSec: +(sum('FunctionCall') / seconds).toFixed(1),
    layerizeMsPerFrame: +(sum('Layerize') / frames).toFixed(2),
    forcedLayouts: count('Blink.ForcedStyleAndLayout.UpdateTime'),
    top: process.env.TOP ? Object.entries(on.reduce((m, e) => ((m[e.name] = (m[e.name] ?? 0) + e.dur / 1000), m), {})).sort((a, b) => b[1] - a[1]).slice(0, 30).map(([k, v]) => `${(v / seconds).toFixed(1)}ms/s ${k}`) : undefined,
    longestTaskMs: +Math.max(0, ...on.filter((e) => e.name === 'ThreadControllerImpl::RunTask').map((e) => e.dur / 1000)).toFixed(1),
  };
}

const out = { build: base, proxySeconds };

/** A realistic edit: the footage cut every second and a depth caption every 2.5 seconds. */
async function buildProject() {
  await page.locator('[aria-label="Playhead"]').first().focus();
  await page.keyboard.press('Home');
  for (let cut = 0; cut < 14; cut++) {
    for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('s');
  }
  await page.locator('button[aria-label="Text"], button:has-text("Text")').first().click();
  for (let n = 0; n < 7; n++) {
    await page.locator('[aria-label="Playhead"]').first().focus();
    await page.keyboard.press('Home');
    for (let i = 0; i < Math.round(n * 7.5); i++) await page.keyboard.press('Shift+ArrowRight');
    await page.getByRole('button', { name: /Add caption/ }).first().click();
    await page.waitForTimeout(150);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
}
if (process.env.HEAVY) {
  await buildProject();
  out.clips = await page.evaluate(() => document.querySelectorAll('[data-clip]').length);
  // Warm up the person-cutout model and fonts, so the first load isn't counted as playback.
  await seekStart();
  await page.evaluate(() => document.querySelector('button[aria-label="Play"]')?.click());
  await page.waitForTimeout(3000);
}
await seekStart();
let cdp;
if (process.env.PROFILE) {
  cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await cdp.send('Profiler.start');
}
if (process.env.HIDE) await page.addStyleTag({ content: `${process.env.HIDE} { display: none !important; }` });
if (process.env.NODRAW) await page.evaluate(() => { CanvasRenderingContext2D.prototype.drawImage = () => {}; });
out.playback = await traced(() => page.evaluate(() => window.__bench(5000)));
if (cdp) {
  const { profile } = await cdp.send('Profiler.stop');
  const self = new Map();
  const dt = new Map();
  profile.nodes.forEach((n) => dt.set(n.id, 0));
  for (let i = 0; i < profile.samples.length; i++) dt.set(profile.samples[i], dt.get(profile.samples[i]) + (profile.timeDeltas[i] ?? 0));
  for (const n of profile.nodes) {
    const f = n.callFrame;
    const key = `${f.functionName || '(anon)'} ${f.url.split('/').pop()}:${f.lineNumber}`;
    self.set(key, (self.get(key) ?? 0) + dt.get(n.id) / 1000);
  }
  out.profileTopSelfMs = [...self].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([k, v]) => `${v.toFixed(0)}ms ${k}`);
}

// A depth caption at the start, then play over it.
await seekStart();
await page.screenshot({ path: process.env.SHOT ?? 'bench-shot.png' });
await page.locator('button[aria-label="Text"], button:has-text("Text")').first().click();
await page.getByRole('button', { name: /Add caption/ }).first().click();
await page.waitForTimeout(1500);
await seekStart();
out.playbackWithCaption = await traced(() => page.evaluate(() => window.__bench(1800)));

out.seek = await page.evaluate(async () => {
  const v = [...document.querySelectorAll('[data-reel-screen] video')].find((x) => x.readyState >= 1);
  const ms = [];
  for (const t of [9.5, 3.2, 12.7, 6.1, 14.2, 1.3, 8.8, 11.1]) {
    const s = performance.now();
    await new Promise((r) => { v.addEventListener('seeked', r, { once: true }); v.currentTime = t; });
    ms.push(Math.round(performance.now() - s));
  }
  ms.sort((a, b) => a - b);
  return { videoSize: `${v.videoWidth}x${v.videoHeight}`, median: ms[4], max: ms.at(-1) };
});

// Scrub: drag the playhead across the timeline and see how the page keeps up.
const handle = page.locator('[aria-label="Playhead"]').first();
const box = await handle.boundingBox();
await page.evaluate(() => { window.__gaps = []; let last = performance.now(); window.__scrubbing = true; requestAnimationFrame(function f(n) { window.__gaps.push(n - last); last = n; if (window.__scrubbing) requestAnimationFrame(f); }); });
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
for (let i = 0; i < 60; i++) await page.mouse.move(box.x + 10 + i * 9, box.y + box.height / 2);
await page.mouse.up();
out.scrub = await page.evaluate(() => {
  window.__scrubbing = false;
  const g = window.__gaps.slice(1).sort((a, b) => a - b);
  return { frames: g.length, p50: +g[Math.floor(g.length / 2)].toFixed(1), p95: +g[Math.floor(g.length * 0.95)].toFixed(1), max: +g.at(-1).toFixed(1) };
});

console.log(JSON.stringify(out, null, 2));
await browser.close();
