/**
 * Rendering: draws the plan frame by frame in a headless browser (transparent 1080x1920 page,
 * tl.seek(frame / 30), PNG screenshots), encodes each stretch with effects as VP9 WebM with
 * alpha, then lays those stretches over the original video with ffmpeg.
 */
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright-core';
import { MG_CONFIG } from './config.ts';
import { MgError, probe, run } from './proc.ts';
import { fontFaces, packScripts, type EditPlan } from './registry.ts';

export interface Range { start: number; end: number }
export interface Overlay { file: string; start: number }

/** The stretches of the video that have at least one effect, joined when they nearly touch. */
export function effectRanges(plan: EditPlan, videoLength: number, gap = 0.5): Range[] {
  const spans = plan.items
    .map((i) => ({ start: Math.max(0, i.start), end: Math.min(videoLength, i.end) }))
    .filter((r) => r.end > r.start)
    .sort((a, b) => a.start - b.start);
  const out: Range[] = [];
  for (const r of spans) {
    const last = out.at(-1);
    if (last && r.start - last.end <= gap) last.end = Math.max(last.end, r.end);
    else out.push({ ...r });
  }
  return out;
}

async function launch(): Promise<Browser> {
  const path = process.env.MG_CHROMIUM_PATH;
  if (path) return chromium.launch({ executablePath: path });
  for (const channel of ['msedge', 'chrome', 'chromium']) {
    try {
      return await chromium.launch({ channel });
    } catch { /* try the next one */ }
  }
  throw new MgError('No Chromium browser found for rendering. Install Chrome or Edge, or set MG_CHROMIUM_PATH.', 500, 'no-browser');
}

/** Renders every effect range to a transparent WebM. Reports progress from 0 to 1. */
export async function renderOverlays(plan: EditPlan, videoLength: number, dir: string, onProgress: (p: number) => void = () => {}): Promise<Overlay[]> {
  const { fps, width, height } = MG_CONFIG;
  const ranges = effectRanges(plan, videoLength);
  const frames = ranges.map((r) => ({ first: Math.floor(r.start * fps), last: Math.ceil(r.end * fps) - 1 }));
  const total = frames.reduce((n, f) => n + f.last - f.first + 1, 0);
  if (!total) return [];

  const browser = await launch();
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>${await fontFaces()}
html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden;background:transparent}
#stage{position:absolute;left:0;top:0;width:${width}px;height:${height}px;overflow:hidden}
</style></head><body><div id="stage"></div><script>${(await packScripts()).replace(/<\/script/gi, '<\\/script')}</script></body></html>`;
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(async (p) => {
      await Promise.all([...document.fonts].map((font) => font.load()));
      const w = window as unknown as { tl: unknown; MG: { timeline(el: Element, p: unknown): unknown } };
      w.tl = w.MG.timeline(document.getElementById('stage')!, p);
    }, plan);

    const overlays: Overlay[] = [];
    let done = 0;
    for (const [i, f] of frames.entries()) {
      const file = join(dir, `overlay${i}.webm`);
      const ffmpeg = run('ffmpeg', [
        '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
        '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '32',
        '-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1', '-auto-alt-ref', '0', file,
      ], { stdin: true });
      const stdin = ffmpeg.proc.stdin!;
      ffmpeg.done.catch(() => {});
      for (let n = f.first; n <= f.last; n++) {
        await page.evaluate(async (t) => {
          (window as unknown as { tl: { seek(t: number): void } }).tl.seek(t);
          await document.fonts.ready;
        }, n / fps);
        // The caption-safe mask is transparent below 56%. Avoid capturing and encoding empty pixels.
        const clip = plan.safeLayout ? { x: 0, y: 0, width, height: Math.ceil(height * 0.28) * 2 } : undefined;
        const png = await page.screenshot({ type: 'png', omitBackground: true, clip });
        if (!stdin.write(png)) await new Promise((r) => stdin.once('drain', r));
        done++;
        if (done % 10 === 0) onProgress(done / total);
      }
      stdin.end();
      await ffmpeg.done;
      overlays.push({ file, start: f.first / fps });
    }
    onProgress(1);
    return overlays;
  } finally {
    await browser.close();
  }
}

/** Audio codecs an .mp4 can hold as they are. Anything else is re-encoded to AAC. */
const MP4_AUDIO = new Set(['aac', 'mp3', 'opus', 'alac', 'ac3', 'eac3', 'flac']);

/**
 * Lays the overlays on the original video. While split_wave is on screen the speaker is
 * scaled to 0.6 and moved to the lower part of the frame.
 */
export async function composite(original: string, overlays: Overlay[], plan: EditPlan, out: string, onProgress: (p: number) => void = () => {}) {
  const { fps, width, height } = MG_CONFIG;
  const W = plan.aspect === '16:9' ? height : width;
  const H = plan.aspect ? width : height;
  const info = await probe(original);
  const duration = info.duration;
  const args = ['-hide_banner', '-loglevel', 'info', '-nostats', '-progress', 'pipe:2', '-y', '-i', original];
  for (const o of overlays) args.push('-c:v', 'libvpx-vp9', '-i', o.file);

  const f: string[] = [`[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase,crop=${W}:${H},setsar=1,fps=${fps}[b0]`];
  let base = 'b0';
  const splits = plan.items.filter((i) => i.template === 'split_wave');
  if (splits.length) {
    const sw = Math.round(W * 0.6 / 2) * 2, sh = Math.round(H * 0.6 / 2) * 2;
    const when = splits.map((s) => `between(t,${s.start.toFixed(3)},${s.end.toFixed(3)})`).join('+');
    f.push(`[b0]split[bA][bB]`, `[bB]scale=${sw}:${sh},pad=${W}:${H}:${(W - sw) / 2}:${H - sh}:color=0x0e0f12[small]`, `[bA][small]overlay=0:0:enable='${when}'[b1]`);
    base = 'b1';
  }
  overlays.forEach((o, i) => {
    const resize = plan.aspect ? 'scale=608:-2,' : '';
    f.push(`[${i + 1}:v]${resize}setpts=PTS-STARTPTS+${o.start.toFixed(4)}/TB[o${i}]`, `[${base}][o${i}]overlay=(W-w)/2:0:eof_action=pass:format=auto[v${i}]`);
    base = `v${i}`;
  });
  f.push(`[${base}]format=yuv420p[vout]`);

  args.push('-filter_complex', f.join(';'), '-map', '[vout]');
  if (info.hasAudio) args.push('-map', '0:a:0', '-c:a', MP4_AUDIO.has(info.audioCodec ?? '') ? 'copy' : 'aac', ...(MP4_AUDIO.has(info.audioCodec ?? '') ? [] : ['-b:a', '192k']));
  args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-r', String(fps), '-t', duration.toFixed(3), '-movflags', '+faststart', out);

  await run('ffmpeg', args, {
    onStderr: (chunk) => {
      const m = /out_time_us=(\d+)/.exec(chunk);
      if (m && duration) onProgress(Math.min(1, Number(m[1]) / 1e6 / duration));
    },
  }).done;
  onProgress(1);
}
