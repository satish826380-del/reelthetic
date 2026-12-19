/**
 * Face track and person masks for the prepare job. MediaPipe's models run in headless Chrome (the same
 * models the editor uses for its live cutout), driven by vision-page.html. A small local HTTP server
 * gives the page the proxy video, the libraries and the models, and takes back the masks, which are
 * piped straight into ffmpeg to make the mask video (white = person).
 */
import { spawn } from 'node:child_process';
import { createReadStream, readFileSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { chromium, type Browser } from 'playwright-core';
import { FFMPEG } from '../server/media/ffmpeg.ts';
import { smoothFaces, type RawFace } from './analysis.ts';

const ROOT = process.cwd();
const FILES: Record<string, [string, string]> = {
  '/': [join(ROOT, 'worker', 'vision-page.html'), 'text/html'],
  '/lib/mediabunny.mjs': [join(ROOT, 'node_modules', 'mediabunny', 'dist', 'bundles', 'mediabunny.mjs'), 'text/javascript'],
  '/lib/vision.mjs': [join(ROOT, 'node_modules', '@mediapipe', 'tasks-vision', 'vision_bundle.mjs'), 'text/javascript'],
  '/wasm/vision_wasm_internal.js': [join(ROOT, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm', 'vision_wasm_internal.js'), 'text/javascript'],
  '/wasm/vision_wasm_internal.wasm': [join(ROOT, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm', 'vision_wasm_internal.wasm'), 'application/wasm'],
  '/models/blaze_face_short_range.tflite': [join(ROOT, 'public', 'models', 'blaze_face_short_range.tflite'), 'application/octet-stream'],
  '/models/selfie_segmenter.tflite': [join(ROOT, 'public', 'models', 'selfie_segmenter.tflite'), 'application/octet-stream'],
};

export interface VisionResult {
  face: { every: number; boxes: ReturnType<typeof smoothFaces> };
  /** Most faces seen in one sample; more than one means someone else is in shot. */
  maxFaces: number;
  mask: { fps: number; width: number; height: number; frames: number };
}

async function launch(): Promise<Browser> {
  const path = process.env.CHROME_PATH || process.env.MG_CHROMIUM_PATH;
  if (path) return chromium.launch({ executablePath: path });
  for (const channel of ['chrome', 'msedge', 'chromium']) {
    try {
      return await chromium.launch({ channel });
    } catch {
      // Try the next one.
    }
  }
  throw new Error('No Chrome or Edge found for face and person analysis. Install one or set CHROME_PATH.');
}

const body = (req: IncomingMessage) =>
  new Promise<Buffer>((resolve, reject) => {
    const parts: Buffer[] = [];
    req.on('data', (d: Buffer) => parts.push(d));
    req.on('end', () => resolve(Buffer.concat(parts)));
    req.on('error', reject);
  });

/** Even size with the given short side, keeping the proxy's shape. */
export function maskSize(width: number, height: number, short = 288) {
  const k = short / Math.min(width, height);
  const even = (n: number) => Math.max(2, Math.round(n / 2) * 2);
  return { width: even(width * k), height: even(height * k) };
}

export async function analyseVision(proxy: string, size: { width: number; height: number }, fps: number, maskOut: string, onProgress: (f: number) => void): Promise<VisionResult> {
  const { width: W, height: H } = maskSize(size.width, size.height);
  const enc = spawn(FFMPEG, ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${W}x${H}`, '-r', String(fps), '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-g', String(Math.round(fps)), '-movflags', '+faststart', maskOut], { windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
  let encErr = '';
  enc.stderr.on('data', (d) => (encErr = (encErr + d).slice(-2000)));
  const encoded = new Promise<void>((resolve, reject) => {
    enc.on('error', reject);
    enc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`Mask encoding failed: ${encErr}`))));
  });

  let finish!: (v: { face: unknown[]; frames: number }) => void;
  let fail!: (e: Error) => void;
  const result = new Promise<{ face: unknown[]; frames: number }>((res, rej) => ((finish = res), (fail = rej)));
  const videoSize = (await stat(proxy)).size;

  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x');
      if (req.method === 'POST') {
        const data = await body(req);
        if (url.pathname === '/mask') {
          if (!enc.stdin.write(data)) await new Promise((r) => enc.stdin.once('drain', r));
        } else if (url.pathname === '/progress') {
          const p = JSON.parse(String(data)) as { done: number; total: number };
          onProgress(p.done / Math.max(1, p.total));
        } else if (url.pathname === '/done') finish(JSON.parse(String(data)));
        else if (url.pathname === '/error') fail(new Error(`Vision page: ${String(data).slice(0, 800)}`));
        res.writeHead(204).end();
        return;
      }
      if (url.pathname === '/video') {
        const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
        if (m) {
          const start = Number(m[1]);
          const end = m[2] ? Math.min(Number(m[2]), videoSize - 1) : videoSize - 1;
          res.writeHead(206, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${videoSize}`, 'Content-Length': end - start + 1 });
          createReadStream(proxy, { start, end }).pipe(res);
        } else {
          res.writeHead(200, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': videoSize });
          createReadStream(proxy).pipe(res);
        }
        return;
      }
      const f = FILES[url.pathname];
      if (!f) return void res.writeHead(404).end();
      res.writeHead(200, { 'Content-Type': f[1] }).end(readFileSync(f[0]));
    } catch (e) {
      res.writeHead(500).end(String(e));
    }
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as AddressInfo).port;

  let browser: Browser | null = null;
  try {
    browser = await launch();
    const page = await browser.newPage();
    page.on('pageerror', (e) => fail(e));
    await page.goto(`http://127.0.0.1:${port}/?w=${W}&h=${H}&pw=${size.width}&ph=${size.height}&fps=${fps}`);
    const out = await result;
    enc.stdin.end();
    await encoded;
    const raw = out.face as (RawFace | [number, number, number, number, number, number, number])[];
    const every = 0.1;
    const trimmed = raw.map((r) => (r[1] === null ? ([r[0], null] as RawFace) : (r.slice(0, 6) as RawFace)));
    const maxFaces = raw.reduce((n, r) => Math.max(n, r[1] === null ? 0 : (r[6] as number) ?? 1), 0);
    return { face: { every, boxes: smoothFaces(trimmed, every) }, maxFaces, mask: { fps, width: W, height: H, frames: out.frames } };
  } catch (e) {
    enc.kill();
    throw e;
  } finally {
    await browser?.close().catch(() => {});
    server.close();
  }
}
