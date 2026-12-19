/**
 * The render worker: a long-running Node process with ffmpeg, separate from the web app (Vercel
 * functions can't run long renders). It asks the app for work over HTTP, renders, uploads the MP4 and
 * reports back. Run several for more throughput; the app hands each job to one worker.
 *
 *   APP_URL=http://localhost:5173 WORKER_TOKEN=... node --experimental-strip-types worker/index.ts
 *
 * Env: APP_URL, WORKER_TOKEN (same as the app), WORKER_ID, POLL_MS (2000), WORK_DIR (os tmp),
 * FONT_FILE / FONT_FILE_DEVANAGARI, FFMPEG_PATH / FFPROBE_PATH.
 */
import { existsSync } from 'node:fs';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { FFMPEG, run } from '../server/media/ffmpeg.ts';
import { parseTimeline, type Timeline } from '../src/lib/timeline/schema.ts';
import { APP, CACHE, ID, TOKEN, WORK, api, fetchTo, log, post, progressFor, putFile } from './client.ts';
import { audioArgs, parseLoudnorm, renderArgs, type Inputs } from './graph.ts';
import { prepare, type PrepareClaim } from './prepare.ts';
import { makeReport } from './report.ts';

const POLL = Number(process.env.POLL_MS || 2000);

interface RenderClaim {
  job: { id: string; project_id: string; type: 'preview' | 'final'; timeline_version: number };
  timeline: unknown;
  media: Record<string, { url: string; name: string; info: { audio?: unknown; video?: { fps?: number } } }>;
  sfx: Record<string, { url: string; peak_s: number; duration_s: number } | null>;
}
type Claim = RenderClaim | PrepareClaim;

function findFont(env: string | undefined, candidates: string[]) {
  if (env) return env;
  return candidates.find((c) => existsSync(c));
}

const FONTS = {
  latin: findFont(process.env.FONT_FILE, [
    'C:/Windows/Fonts/arialbd.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/dejavu/DejaVuSans-Bold.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
  ]) ?? '',
  devanagari: findFont(process.env.FONT_FILE_DEVANAGARI, [
    'C:/Windows/Fonts/Nirmala.ttc', 'C:/Windows/Fonts/Nirmala.ttf', '/usr/share/fonts/truetype/noto/NotoSansDevanagari-Bold.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansDevanagari-Bold.ttf',
  ]),
};

async function render(claim: RenderClaim) {
  const { job } = claim;
  const dir = join(WORK, job.id);
  await mkdir(dir, { recursive: true });
  const progress = progressFor(job.id);
  try {
    const parsed = parseTimeline(claim.timeline);
    if (!parsed.ok) throw new Error(`Invalid timeline: ${parsed.errors.join('; ')}`);
    const t: Timeline = parsed.timeline;
    if (!FONTS.latin && t.elements.some((e) => e.text.trim())) throw new Error('No font found for text. Set FONT_FILE.');

    await progress(2, 'Downloading media', true);
    const used = new Set(t.shots.map((s) => s.media_id ?? t.source.media_id));
    const media: Inputs['media'] = {};
    for (const id of used) {
      const m = claim.media[id];
      if (!m) throw new Error(`Media ${id} is missing.`);
      media[id] = { path: await fetchTo(m.url, `media-${id}`), hasAudio: !!m.info.audio, fps: m.info.video?.fps };
    }
    const sfx: Inputs['sfx'] = {};
    for (const [id, s] of Object.entries(claim.sfx)) if (s) sfx[id] = await fetchTo(s.url, `sfx-${id}`);
    const texts = join(dir, 'text');
    await mkdir(texts, { recursive: true });
    const pending: Promise<void>[] = [];
    const inputs: Inputs = {
      media, sfx, fonts: { latin: FONTS.latin, devanagari: FONTS.devanagari },
      textFile: (id, text) => {
        const p = join(texts, `${id.replace(/[^\w-]/g, '_')}.txt`);
        pending.push(writeFile(p, text, 'utf8'));
        return p;
      },
    };

    await progress(8, 'Measuring loudness', true);
    const pass1 = audioArgs(t, inputs);
    const measured = parseLoudnorm((await run(FFMPEG, pass1.args)).stderr);

    const out = join(dir, 'out.mp4');
    const { plan, args } = renderArgs(t, inputs, measured, { type: job.type }, out);
    await Promise.all(pending);
    await progress(12, 'Rendering', true);
    await run(FFMPEG, args, {
      onLine: (line) => {
        const m = line.match(/^out_time_us=(\d+)/);
        if (m) void progress(12 + Math.min(1, Number(m[1]) / 1e6 / plan.duration) * 76, 'Rendering');
      },
    });

    await progress(90, 'Measuring the result', true);
    const report = await makeReport(out, t, plan.warnings);

    await progress(95, 'Uploading', true);
    await putFile(`/api/worker/jobs/${job.id}/output?worker_id=${encodeURIComponent(ID)}`, out, 'video/mp4');
    await post(`/api/worker/jobs/${job.id}`, { worker_id: ID, done: true, report });
    log(`job ${job.id} done: ${report.resolution} ${report.duration_s}s ${report.integrated_lufs} LUFS`);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log(`job ${job.id} failed:`, message);
    await post(`/api/worker/jobs/${job.id}`, { worker_id: ID, error: message.slice(-1800) }).catch(() => {});
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function runPrepare(claim: PrepareClaim) {
  try {
    await prepare(claim, progressFor(claim.job.id));
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    log(`prepare ${claim.job.id} failed:`, message);
    await post(`/api/worker/jobs/${claim.job.id}`, { worker_id: ID, error: message.slice(-1800) }).catch(() => {});
  }
}

/** Keeps the download cache under ~20 GB by deleting the oldest files. */
async function trimCache(limit = Number(process.env.CACHE_BYTES || 20e9)) {
  const files = await Promise.all((await readdir(CACHE)).map(async (f) => ({ f, s: await stat(join(CACHE, f)) })));
  let total = files.reduce((n, x) => n + x.s.size, 0);
  for (const x of files.sort((a, b) => a.s.atimeMs - b.s.atimeMs)) {
    if (total <= limit) break;
    await rm(join(CACHE, x.f), { force: true });
    total -= x.s.size;
  }
}

let stopping = false;
for (const sig of ['SIGINT', 'SIGTERM'] as const) process.on(sig, () => {
  log('stopping after the current job');
  stopping = true;
});

async function main() {
  if (!TOKEN) throw new Error('Set WORKER_TOKEN (the same value as the web app).');
  await mkdir(CACHE, { recursive: true });
  await run(FFMPEG, ['-version']);
  log(`render worker ${ID} polling ${APP}`);
  while (!stopping) {
    try {
      const res = await api('/api/worker/claim', { method: 'POST', body: JSON.stringify({ worker_id: ID, types: ['preview', 'final', 'prepare'] }) });
      if (res.status === 200) {
        const claim = (await res.json()) as Claim;
        log(`job ${claim.job.id} (${claim.job.type}) claimed`);
        if (claim.job.type === 'prepare') await runPrepare(claim as PrepareClaim);
        else await render(claim as RenderClaim);
        await trimCache().catch(() => {});
        continue;
      }
    } catch (e) {
      log('poll failed:', e instanceof Error ? e.message : e);
    }
    await new Promise((r) => setTimeout(r, POLL));
  }
}

void main().catch((e) => {
  console.error(e);
  process.exit(1);
});
