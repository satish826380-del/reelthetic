/**
 * Background jobs: upload -> audio -> transcript -> edit plan -> overlay render -> composite.
 * Each job keeps its files in its own folder (MG_CONFIG.dataDir/<id>): the original upload,
 * transcript.json (segments and word timestamps), plan.json, output.mp4 and job.json.
 * Jobs run one at a time, since rendering uses a whole browser.
 */
import { randomUUID } from 'node:crypto';
import { appendFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { transcribeVideoAudio } from './audio.ts';
import { MG_CONFIG } from './config.ts';
import { makeEditPlan, type PlanUsage } from './editPlan.ts';
import type { MotionStyle } from '../../src/lib/motionStyles.ts';
import { stylePlan } from './stylePlan.ts';
import { MgError, probe } from './proc.ts';
import { composite, renderOverlays } from './render.ts';

export type Stage = 'queued' | 'extracting' | 'transcribing' | 'planning' | 'rendering' | 'compositing' | 'done' | 'failed';

export interface Job {
  id: string;
  stage: Stage;
  /** 0..1 over the whole job. */
  progress: number;
  fileName: string;
  ext: string;
  language: string;
  style?: MotionStyle;
  aspect?: '16:9' | '1:1';
  moments?: { start: number; end: number }[];
  duration: number;
  createdAt: string;
  finishedAt?: string;
  error?: string;
  /** True when the plan failed validation twice and plain captions were used. */
  fallback?: boolean;
  planErrors?: string[];
  effects?: number;
  cost?: { groqAudioSeconds: number; deepgramAudioSeconds: number; llm?: PlanUsage };
}

const store = ((globalThis as { __mgJobs?: Map<string, Job> }).__mgJobs ??= new Map());
let line: Promise<unknown> = Promise.resolve();

export const jobDir = (id: string) => join(MG_CONFIG.dataDir, id);
export const isJobId = (id: string) => /^[0-9a-f-]{36}$/.test(id);

async function save(job: Job) {
  store.set(job.id, job);
  await writeFile(join(jobDir(job.id), 'job.json'), JSON.stringify(job, null, 2)).catch(() => {});
}

export async function getJob(id: string): Promise<Job | null> {
  if (!isJobId(id)) return null;
  return store.get(id) ?? (await readFile(join(jobDir(id), 'job.json'), 'utf8').then(JSON.parse).catch(() => null));
}

/** Makes a job folder for an upload. The caller writes the file to `path`, then calls startJob. */
export async function newJob(fileName: string, language: string, style?: MotionStyle) {
  const ext = (/\.(mp4|mov|webm)$/i.exec(fileName)?.[0] ?? '').toLowerCase();
  if (!MG_CONFIG.extensions.includes(ext)) throw new MgError('Upload an .mp4, .mov or .webm video.', 415, 'bad-type');
  const id = randomUUID();
  await mkdir(jobDir(id), { recursive: true });
  const job: Job = { id, style, stage: 'queued', progress: 0, fileName, ext, language, duration: 0, createdAt: new Date().toISOString() };
  return { job, path: join(jobDir(id), `original${ext}`) };
}

/** Checks the upload, then queues the work. Throws (and deletes the folder) if it is refused. */
export async function startJob(job: Job) {
  const original = join(jobDir(job.id), `original${job.ext}`);
  try {
    const info = await probe(original).catch(() => { throw new MgError('That file isn’t a video we can read.', 422, 'bad-video'); });
    if (!info.hasVideo) throw new MgError('That file has no video track.', 422, 'bad-video');
    if (info.duration > MG_CONFIG.maxSeconds + 0.5)
      throw new MgError(`Videos can be at most ${Math.round(MG_CONFIG.maxSeconds / 60 * 10) / 10} minutes long; this one is ${Math.round(info.duration)} s.`, 413, 'too-long');
    job.duration = info.duration;
  } catch (e) {
    await rm(jobDir(job.id), { recursive: true, force: true });
    throw e;
  }
  await save(job);
  line = line.then(() => runJob(job)).catch(() => {});
}

/** Weights of each stage in the progress bar. */
const SPAN: Record<string, [number, number]> = {
  extracting: [0, 0.05], transcribing: [0.05, 0.2], planning: [0.2, 0.3], rendering: [0.3, 0.85], compositing: [0.85, 1],
};

async function runJob(job: Job) {
  const dir = jobDir(job.id);
  const original = join(dir, `original${job.ext}`);
  let last = 0;
  const step = async (stage: Stage, p = 0) => {
    const [a, b] = SPAN[stage] ?? [0, 1];
    job.stage = stage;
    job.progress = a + (b - a) * p;
    // Save at most a few times a second.
    if (Date.now() - last > 300 || p === 0 || p === 1) {
      last = Date.now();
      await save(job);
    }
  };
  try {
    const transcript = await transcribeVideoAudio(original, {
      language: job.language, workDir: dir,
      onStage: (s, p) => void step(s, p ?? 0),
    });
    job.cost = { groqAudioSeconds: transcript.audioSeconds.groq, deepgramAudioSeconds: transcript.audioSeconds.deepgram };
    // The "database" for words: every word timestamp is kept with the job.
    await writeFile(join(dir, 'transcript.json'), JSON.stringify(transcript));

    await step('planning');
    const planned = await makeEditPlan(transcript.segments, job.duration, { language: transcript.language || job.language });
    job.cost.llm = planned.usage;
    job.fallback = planned.fallback;
    job.planErrors = planned.errors;
    // A selected pack can still animate transcript lines when the planner is busy.
    const styled = job.style && await stylePlan(job.style, planned.plan, transcript.segments, job.duration, transcript.words);
    const plan = styled ? styled.plan : planned.plan;
    if (job.aspect) plan.aspect = job.aspect;
    job.moments = styled ? styled.moments : plan.items.map(({ start, end }) => ({ start, end }));
    job.effects = job.moments.length;
    await writeFile(join(dir, 'plan.json'), JSON.stringify(plan, null, 2));
    await logCost(job);

    await step('rendering');
    const overlays = await renderOverlays(plan, job.duration, dir, (p) => void step('rendering', p));
    await step('compositing');
    await composite(original, overlays, plan, join(dir, 'output.mp4'), (p) => void step('compositing', p));
    for (const o of overlays) await rm(o.file, { force: true });

    job.stage = 'done';
    job.progress = 1;
    job.finishedAt = new Date().toISOString();
    await save(job);
  } catch (e) {
    console.error('[mg job]', job.id, e);
    job.stage = 'failed';
    job.error = e instanceof MgError ? e.message : `Rendering failed: ${(e as Error).message}`;
    job.finishedAt = new Date().toISOString();
    await save(job);
  }
}

/** One line per job in .cache/mg-jobs/cost.log, and in the server console. */
async function logCost(job: Job) {
  const line = { job: job.id, at: new Date().toISOString(), duration: job.duration, ...job.cost };
  console.log('[mg cost]', JSON.stringify(line));
  await appendFile(join(MG_CONFIG.dataDir, 'cost.log'), `${JSON.stringify(line)}\n`).catch(() => {});
}
