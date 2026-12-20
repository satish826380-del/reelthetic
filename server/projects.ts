/**
 * Projects, media, timeline versions and render jobs. Every read and write that takes a user checks
 * that the project belongs to them; there is no way to reach another user's data through these.
 */
import { extname } from 'node:path';
import { parseTimeline, timelineDuration, type Timeline } from '../src/lib/timeline/schema.ts';
import { HttpError, type User } from './auth.ts';
import { all, exec, json, newId, now, one, tx } from './db/index.ts';
import { probe, type ProbeInfo } from './media/ffmpeg.ts';
import { sfxUrl } from './sfx.ts';
import { appUrl, exists, hasStorage, put, signedUploadUrl, signedUrl, storageUrl } from './storage.ts';
import { pausesOf } from './audioTranscripts.ts';
import type { Transcript } from '../src/types';

export interface ProjectRow {
  id: string;
  user_id: string;
  title: string;
  style_id: string | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface MediaRow {
  id: string;
  project_id: string;
  kind: string;
  name: string;
  storage_key: string;
  proxy_key: string | null;
  info: string;
  created_at: string;
}

export interface JobRow {
  id: string;
  project_id: string;
  type: 'preview' | 'final' | 'prepare';
  status: 'queued' | 'running' | 'done' | 'failed';
  progress: number;
  timeline_version: number | null;
  media_id: string | null;
  options: string;
  output_url: string | null;
  report: string | null;
  error: string | null;
  stage: string;
  worker_id: string | null;
  attempts: number;
  created_at: string;
  started_at: string | null;
  heartbeat_at: string | null;
  finished_at: string | null;
}

// ---- Projects ----

export function listProjects(user: User) {
  return all<ProjectRow & { duration: number | null }>(
    `SELECT p.*, (SELECT (m.info::jsonb->>'duration')::float8 FROM media m WHERE m.project_id = p.id AND m.kind = 'video' ORDER BY m.created_at LIMIT 1) AS duration
     FROM projects p WHERE p.user_id = ? ORDER BY p.updated_at DESC`,
    user.id,
  );
}

export async function createProject(user: User, title: string) {
  const id = newId();
  await exec('INSERT INTO projects (id, user_id, title) VALUES (?, ?, ?)', id, user.id, title.trim().slice(0, 120) || 'Untitled');
  return ownProject(user, id);
}

/** The project, if it is this user's. 404 otherwise (never 403, so ids don't leak). */
export async function ownProject(user: User, id: string): Promise<ProjectRow> {
  const p = await one<ProjectRow>('SELECT * FROM projects WHERE id = ? AND user_id = ?', id, user.id);
  if (!p) throw new HttpError(404, 'No such project.');
  return p;
}

export async function updateProject(user: User, id: string, patch: { title?: string; style_id?: string | null }) {
  await ownProject(user, id);
  if (patch.title !== undefined) await exec('UPDATE projects SET title = ?, updated_at = ? WHERE id = ?', patch.title.trim().slice(0, 120) || 'Untitled', now(), id);
  if (patch.style_id && !await one('SELECT 1 FROM style_presets WHERE preset_id = ?', patch.style_id)) throw new HttpError(400, `No style "${patch.style_id}".`);
  if (patch.style_id !== undefined) await exec('UPDATE projects SET style_id = ?, updated_at = ? WHERE id = ?', patch.style_id, now(), id);
  return ownProject(user, id);
}

const touch = async (projectId: string) => await exec('UPDATE projects SET updated_at = ? WHERE id = ?', now(), projectId);

// ---- Media ----

const EXT = /^\.(mp4|mov|m4v|webm|mkv|mp3|wav|m4a|aac)$/i;

export const LANGUAGES = ['auto', 'hi', 'en', 'hinglish'] as const;
export type Language = (typeof LANGUAGES)[number];
export const isLanguage = (v: unknown): v is Language => LANGUAGES.includes(v as Language);

export async function addMedia(user: User, projectId: string, name: string, body: ReadableStream, language: Language = 'auto') {
  await ownProject(user, projectId);
  const id = newId();
  const ext = EXT.test(extname(name)) ? extname(name).toLowerCase() : '.mp4';
  const key = `originals/${id}${ext}`;
  await put(key, body);
  let info: ProbeInfo;
  try {
    // ffprobe reads just the headers it needs over HTTP, so the upload is never copied back down.
    info = await probe((await storageUrl(key, 600))!);
  } catch {
    throw new HttpError(415, 'That file isn’t a video or sound ffmpeg can read.');
  }
  const kind = info.video ? 'video' : info.audio ? 'audio' : null;
  if (!kind) throw new HttpError(415, 'That file has no picture or sound.');
  await exec('INSERT INTO media (id, project_id, kind, name, storage_key, info) VALUES (?, ?, ?, ?, ?, ?)', id, projectId, kind, name.slice(0, 200), key, JSON.stringify(info));
  await touch(projectId);
  if (kind === 'video') await queuePrepare(projectId, id, language);
  return mediaOut((await one<MediaRow>('SELECT * FROM media WHERE id = ?', id))!);
}

/** What the browser read about a file it registers (no ffprobe on hosts like Vercel). */
export interface ClientInfo {
  duration: number;
  size_bytes: number;
  width?: number;
  height?: number;
  fps?: number;
  has_audio?: boolean;
}

const finite = (n: unknown, max: number) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max ? n : 0);

/**
 * Adds a file the editor holds to the project without sending it through the app server: the row is
 * made from what the browser read, and, when storage is set up, a one-time link is returned so the
 * browser uploads the file straight to the bucket. Claude sees the media as soon as it's registered.
 */
export async function registerMedia(user: User, projectId: string, name: string, kind: 'video' | 'audio', c: ClientInfo) {
  await ownProject(user, projectId);
  // The same file registered again (a retried or interrupted request) is the same media.
  const size = Math.round(finite(c.size_bytes, 1e12));
  const same = await one<MediaRow>("SELECT * FROM media WHERE project_id = ? AND name = ? AND kind = ? AND (info::jsonb->>'size_bytes')::bigint = ? ORDER BY created_at LIMIT 1",
    projectId, name.slice(0, 200), kind, size);
  if (same) {
    const stored = hasStorage() && (await exists(same.storage_key).catch(() => false));
    const upload_url = hasStorage() && !stored ? await signedUploadUrl(same.storage_key).catch(() => null) : null;
    return { media: mediaOut(same), upload_url };
  }
  const id = newId();
  const ext = EXT.test(extname(name)) ? extname(name).toLowerCase() : kind === 'audio' ? '.m4a' : '.mp4';
  const key = `originals/${id}${ext}`;
  const width = Math.round(finite(c.width, 16384));
  const height = Math.round(finite(c.height, 16384));
  const info: ProbeInfo = {
    duration: finite(c.duration, 86400),
    size_bytes: size,
    format: ext.slice(1),
    video: kind === 'video' ? { codec: '', width, height, rotation: 0, fps: finite(c.fps, 240) || 30, display_width: width, display_height: height, pix_fmt: '' } : null,
    audio: c.has_audio === false ? null : { codec: '', sample_rate: 48000, channels: 2 },
  };
  await exec('INSERT INTO media (id, project_id, kind, name, storage_key, info) VALUES (?, ?, ?, ?, ?, ?)', id, projectId, kind, name.slice(0, 200), key, JSON.stringify(info));
  await touch(projectId);
  const upload_url = hasStorage() ? await signedUploadUrl(key).catch((e) => (console.warn('[media] upload link:', (e as Error).message), null)) : null;
  return { media: mediaOut((await one<MediaRow>('SELECT * FROM media WHERE id = ?', id))!), upload_url };
}

async function ownMedia(user: User, mediaId: string) {
  const m = await one<MediaRow>('SELECT m.* FROM media m JOIN projects p ON p.id = m.project_id WHERE m.id = ? AND p.user_id = ?', mediaId, user.id);
  if (!m) throw new HttpError(404, 'No such media.');
  return m;
}

/** After the browser's direct upload: checks the file arrived and queues its analysis (needs the render worker). */
export async function mediaUploaded(user: User, mediaId: string, language: Language) {
  const m = await ownMedia(user, mediaId);
  if (!(await exists(m.storage_key))) throw new HttpError(409, 'The file hasn’t arrived in storage yet.');
  return m.kind === 'video' ? await queuePrepare(m.project_id, m.id, language) : null;
}

/**
 * Keeps a transcript the editor made (Groq, through /api/transcribe) on the media, so Claude's
 * get_project has the words and pauses even when no render worker has analysed the video.
 */
export async function saveMediaTranscript(user: User, mediaId: string, t: Transcript, language: Language) {
  const m = await ownMedia(user, mediaId);
  const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0);
  const words = (Array.isArray(t?.words) ? t.words : []).slice(0, 100_000)
    .filter((w) => w && typeof w.word === 'string' && w.word.trim())
    .map((w) => ({ word: w.word.trim().slice(0, 100), start: num(w.start), end: num(w.end) }));
  if (!words.length) throw new HttpError(400, 'The transcript has no words.');
  const segments = (Array.isArray(t.segments) ? t.segments : []).slice(0, 20_000)
    .filter((q) => q && typeof q.text === 'string').map((q) => ({ text: q.text.slice(0, 2000), start: num(q.start), end: num(q.end) }));
  const duration = num(t.duration) || json<{ duration?: number }>(m.info, {}).duration || words[words.length - 1].end;
  const clean = { language: typeof t.language === 'string' ? t.language.slice(0, 20) : '', text: words.map((w) => w.word).join(' '), words, segments, duration, source: 'editor' };
  const pauses = pausesOf(words, duration);
  // A running worker analysis will write its own transcript; otherwise this one is the analysis.
  await exec(`INSERT INTO media_analysis (media_id, status, language, transcript, pauses, updated_at) VALUES (?, 'done', ?, ?, ?, ?)
        ON CONFLICT(media_id) DO UPDATE SET transcript = excluded.transcript, pauses = excluded.pauses, language = excluded.language,
          status = CASE WHEN media_analysis.status = 'running' THEN media_analysis.status ELSE 'done' END, updated_at = excluded.updated_at`,
    m.id, language, JSON.stringify(clean), JSON.stringify(pauses), now());
  await touch(m.project_id);
  return { words: words.length, pauses: pauses.length };
}

export const mediaOut = (m: MediaRow) => ({
  id: m.id, kind: m.kind, name: m.name, info: json<ProbeInfo | null>(m.info, null),
  url: signedUrl(m.proxy_key ?? m.storage_key), original_url: signedUrl(m.storage_key),
});

export async function projectMedia(projectId: string) {
  return await all<MediaRow>('SELECT * FROM media WHERE project_id = ? ORDER BY created_at', projectId);
}

// ---- Media analysis (Phase 3) ----

/** Queues the analysis of one video: proxy, transcript, pauses, face track, person masks, thumbnails. */
export async function queuePrepare(projectId: string, mediaId: string, language: Language) {
  return await tx(async () => {
    const running = await one<{ id: string }>("SELECT id FROM render_jobs WHERE media_id = ? AND type = 'prepare' AND status IN ('queued','running')", mediaId);
    if (running) return running.id;
    await exec(`INSERT INTO media_analysis (media_id, status, language, updated_at) VALUES (?, 'queued', ?, ?)
          ON CONFLICT(media_id) DO UPDATE SET status = 'queued', language = excluded.language, error = NULL, updated_at = excluded.updated_at`, mediaId, language, now());
    const id = newId();
    await exec("INSERT INTO render_jobs (id, project_id, type, media_id, options) VALUES (?, ?, 'prepare', ?, ?)", id, projectId, mediaId, JSON.stringify({ language }));
    return id;
  });
}

export async function reprepare(user: User, mediaId: string, language: Language) {
  const m = await one<MediaRow>('SELECT m.* FROM media m JOIN projects p ON p.id = m.project_id WHERE m.id = ? AND p.user_id = ?', mediaId, user.id);
  if (!m) throw new HttpError(404, 'No such media.');
  if (m.kind !== 'video') throw new HttpError(400, 'Only videos are analysed.');
  return queuePrepare(m.project_id, m.id, language);
}

interface AnalysisRow {
  media_id: string; status: string; language: string; info: string | null; transcript: string | null; pauses: string | null;
  face_track: string | null; face_summary: string | null; mask_key: string | null; mask_info: string | null; thumbs: string | null;
  warnings: string; error: string | null; updated_at: string;
}

export async function analysisRow(mediaId: string) {
  return await one<AnalysisRow>('SELECT * FROM media_analysis WHERE media_id = ?', mediaId);
}

/** The analysis with stored files turned into signed links. `base` makes them absolute (for Claude). */
export async function analysisOut(mediaId: string, base = '') {
  const a = await analysisRow(mediaId);
  if (!a) return null;
  const job = await one<JobRow>("SELECT * FROM render_jobs WHERE media_id = ? AND type = 'prepare' ORDER BY created_at DESC LIMIT 1", mediaId);
  const thumbs = json<{ every: number; width: number; keys: string[] } | null>(a.thumbs, null);
  return {
    media_id: a.media_id, status: a.status, language: a.language, error: a.error, warnings: json<string[]>(a.warnings, []),
    progress: job?.progress ?? 0, stage: job?.stage ?? '',
    info: json(a.info, null), transcript: json(a.transcript, null), pauses: json(a.pauses, null),
    face_track: json(a.face_track, null), face_summary: json(a.face_summary, null),
    mask: a.mask_key ? { url: signedUrl(a.mask_key, undefined, base), ...json<object>(a.mask_info, {}) } : null,
    thumbnails: thumbs ? { every: thumbs.every, width: thumbs.width, urls: thumbs.keys.map((k) => signedUrl(k, undefined, base)) } : null,
    updated_at: a.updated_at,
  };
}

export async function ownMediaAnalysis(user: User, mediaId: string, base = '') {
  const m = await one<{ id: string }>('SELECT m.id FROM media m JOIN projects p ON p.id = m.project_id WHERE m.id = ? AND p.user_id = ?', mediaId, user.id);
  if (!m) throw new HttpError(404, 'No such media.');
  return analysisOut(mediaId, base);
}

/** Files a prepare job may upload, under prepared/<media id>/. */
export const PREPARED_FILE = /^(proxy\.mp4|mask\.mp4|thumbs\/\d{4,5}\.jpg)$/;

export async function preparedKey(jobId: string, workerId: string, name: string) {
  const j = await workerJob(jobId, workerId);
  if (j.type !== 'prepare' || !j.media_id) throw new HttpError(400, 'Not a prepare job.');
  if (!PREPARED_FILE.test(name)) throw new HttpError(400, `Unexpected file ${name}.`);
  return `prepared/${j.media_id}/${name}`;
}

interface PrepareResult {
  info?: unknown; transcript?: unknown; pauses?: unknown; face_track?: unknown; face_summary?: unknown;
  mask?: { fps: number; width: number; height: number } | null; thumbs?: { every: number; width: number; count: number } | null;
  proxy?: boolean; warnings?: string[];
}

async function savePrepare(j: JobRow, r: PrepareResult) {
  const m = j.media_id!;
  const dir = `prepared/${m}`;
  const thumbs = r.thumbs?.count
    ? { every: r.thumbs.every, width: r.thumbs.width, keys: Array.from({ length: r.thumbs.count }, (_, i) => `${dir}/thumbs/${String(i + 1).padStart(4, '0')}.jpg`) }
    : null;
  const s = (v: unknown) => (v === undefined || v === null ? null : JSON.stringify(v));
  await exec(`UPDATE media_analysis SET status = 'done', info = ?, transcript = ?, pauses = ?, face_track = ?, face_summary = ?,
          mask_key = ?, mask_info = ?, thumbs = ?, warnings = ?, error = NULL, updated_at = ? WHERE media_id = ?`,
    s(r.info), s(r.transcript), s(r.pauses), s(r.face_track), s(r.face_summary),
    r.mask ? `${dir}/mask.mp4` : null, s(r.mask), s(thumbs), JSON.stringify(r.warnings ?? []), now(), m);
  if (r.proxy) await exec('UPDATE media SET proxy_key = ? WHERE id = ?', `${dir}/proxy.mp4`, m);
}

// ---- Timelines ----

export async function latestTimeline(projectId: string) {
  const row = await one<{ version: number; timeline: string; note: string; author: string; created_at: string }>(
    'SELECT version, timeline, note, author, created_at FROM timeline_versions WHERE project_id = ? ORDER BY version DESC LIMIT 1', projectId);
  return row ? { ...row, timeline: JSON.parse(row.timeline) as Timeline } : null;
}

export async function timelineAt(projectId: string, version: number) {
  const row = await one<{ timeline: string }>('SELECT timeline FROM timeline_versions WHERE project_id = ? AND version = ?', projectId, version);
  return row ? (JSON.parse(row.timeline) as Timeline) : null;
}

export function timelineVersions(projectId: string) {
  return all<{ version: number; note: string; author: string; created_at: string }>(
    'SELECT version, note, author, created_at FROM timeline_versions WHERE project_id = ? ORDER BY version DESC', projectId);
}

/** Checks ids against the project and library: the schema alone can't. */
export async function referenceErrors(projectId: string, t: Timeline) {
  const errors: string[] = [];
  const media = new Set((await projectMedia(projectId)).map((m) => m.id));
  if (!media.has(t.source.media_id)) errors.push(`source.media_id: no media ${t.source.media_id} in this project`);
  t.shots.forEach((s, i) => s.media_id && !media.has(s.media_id) && errors.push(`shots.${i}.media_id: no media ${s.media_id} in this project`));
  const known = new Set(await (await all<{ id: string }>('SELECT id FROM sfx')).map((r) => r.id));
  t.sfx.forEach((s, i) => !known.has(s.sfx_id) && errors.push(`sfx.${i}.sfx_id: no sound effect "${s.sfx_id}"`));
  return errors;
}

export async function saveTimeline(user: User, projectId: string, input: unknown, note = '', author: 'user' | 'claude' = 'user') {
  await ownProject(user, projectId);
  const parsed = parseTimeline(input);
  if (!parsed.ok) throw new HttpError(422, `Invalid timeline:\n${parsed.errors.slice(0, 20).join('\n')}`);
  const refs = await referenceErrors(projectId, parsed.timeline);
  if (refs.length) throw new HttpError(422, `Invalid timeline:\n${refs.slice(0, 20).join('\n')}`);
  return await tx(async () => {
    const last = await (await one<{ v: number | null }>('SELECT MAX(version) AS v FROM timeline_versions WHERE project_id = ?', projectId))?.v ?? 0;
    const version = last + 1;
    await exec('INSERT INTO timeline_versions (project_id, version, timeline, note, author) VALUES (?, ?, ?, ?, ?)',
      projectId, version, JSON.stringify(parsed.timeline), note.slice(0, 500), author);
    await exec('UPDATE projects SET updated_at = ?, status = ? WHERE id = ?', now(), author === 'claude' ? 'edited_by_claude' : 'edited', projectId);
    return { version, duration: timelineDuration(parsed.timeline) };
  });
}

// ---- Render jobs ----

export async function createRenderJob(user: User, projectId: string, type: 'preview' | 'final') {
  await ownProject(user, projectId);
  const latest = await latestTimeline(projectId);
  if (!latest) throw new HttpError(409, 'Save a timeline before rendering.');
  const active = (await one<{ n: number }>("SELECT COUNT(*)::int AS n FROM render_jobs WHERE project_id = ? AND type != 'prepare' AND status IN ('queued','running')", projectId))!.n;
  if (active >= 3) throw new HttpError(429, 'This project already has renders waiting. Let them finish first.');
  const id = newId();
  await exec('INSERT INTO render_jobs (id, project_id, type, timeline_version) VALUES (?, ?, ?, ?)', id, projectId, type, latest.version);
  return jobOut((await one<JobRow>('SELECT * FROM render_jobs WHERE id = ?', id))!);
}

export function jobOut(j: JobRow) {
  return {
    id: j.id, project_id: j.project_id, type: j.type, status: j.status, progress: j.progress, stage: j.stage,
    timeline_version: j.timeline_version, media_id: j.media_id, error: j.error,
    output_url: j.output_url ? signedUrl(j.output_url) : null,
    report: json<Record<string, unknown> | null>(j.report, null),
    created_at: j.created_at, finished_at: j.finished_at,
  };
}

export async function ownJob(user: User, id: string) {
  const j = await one<JobRow>('SELECT r.* FROM render_jobs r JOIN projects p ON p.id = r.project_id WHERE r.id = ? AND p.user_id = ?', id, user.id);
  if (!j) throw new HttpError(404, 'No such render.');
  return j;
}

export async function projectJobs(projectId: string, limit = 10) {
  return await all<JobRow>("SELECT * FROM render_jobs WHERE project_id = ? AND type != 'prepare' ORDER BY created_at DESC LIMIT ?", projectId, limit);
}

// ---- Worker side ----

/** A running job without a heartbeat for this long goes back to the queue (the worker died). */
const STALE_MS = 3 * 60_000;
const MAX_ATTEMPTS = 3;

/** Hands the oldest queued job to a worker, atomically. Returns what the worker needs to render it. */
export type JobType = 'preview' | 'final' | 'prepare';
export const JOB_TYPES: JobType[] = ['preview', 'final', 'prepare'];

/**
 * Hands the oldest queued job of a type this worker can run to it, atomically. Workers list the types
 * they handle, so an older worker left running during a deploy never takes a job it doesn't understand.
 */
export async function claimJob(workerId: string, types: JobType[] = ['preview', 'final']) {
  return await tx(async () => {
    const stale = new Date(Date.now() - STALE_MS).toISOString();
    await exec(`UPDATE render_jobs SET status = CASE WHEN attempts >= ? THEN 'failed' ELSE 'queued' END,
            error = CASE WHEN attempts >= ? THEN 'The render worker stopped responding.' ELSE error END, worker_id = NULL
          WHERE status = 'running' AND heartbeat_at < ?`, MAX_ATTEMPTS, MAX_ATTEMPTS, stale);
    const ok = types.filter((t) => JOB_TYPES.includes(t));
    if (!ok.length) return null;
    const job = await one<JobRow>(`SELECT * FROM render_jobs WHERE status = 'queued' AND type IN (${ok.map(() => '?').join(',')}) ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED`, ...ok);
    if (!job) return null;
    const t = now();
    await exec("UPDATE render_jobs SET status = 'running', worker_id = ?, attempts = attempts + 1, started_at = ?, heartbeat_at = ?, progress = 0, stage = 'Starting' WHERE id = ?",
      workerId, t, t, job.id);
    if (job.type === 'prepare') {
      await exec("UPDATE media_analysis SET status = 'running', updated_at = ? WHERE media_id = ?", t, job.media_id!);
      const m = (await one<MediaRow>('SELECT * FROM media WHERE id = ?', job.media_id!))!;
      return {
        job: { id: job.id, project_id: job.project_id, type: job.type, media_id: m.id },
        options: json<{ language?: Language }>(job.options, {}),
        source: { url: signedUrl(m.storage_key), name: m.name, info: json(m.info, {}) },
      };
    }
    const timeline = (await timelineAt(job.project_id, job.timeline_version!))!;
    const media = Object.fromEntries((await projectMedia(job.project_id)).map((m) => [m.id, { url: signedUrl(m.storage_key), name: m.name, info: json(m.info, {}) }]));
    const ids = [...new Set(timeline.sfx.map((s) => s.sfx_id))];
    const sfx = Object.fromEntries(await Promise.all(ids.map(async (id) => {
      const r = await one<{ storage_key: string; peak_s: number; duration_s: number }>('SELECT storage_key, peak_s, duration_s FROM sfx WHERE id = ?', id);
      return [id, r ? { url: sfxUrl(r.storage_key, appUrl()), peak_s: r.peak_s, duration_s: r.duration_s } : null] as const;
    })));
    return { job: { id: job.id, project_id: job.project_id, type: job.type, timeline_version: job.timeline_version }, timeline, media, sfx };
  });
}

async function workerJob(id: string, workerId: string): Promise<JobRow> {
  const j = await one<JobRow>("SELECT * FROM render_jobs WHERE id = ? AND status = 'running'", id);
  if (!j || j.worker_id !== workerId) throw new HttpError(409, 'This job is no longer yours.');
  return j;
}

export async function reportProgress(id: string, workerId: string, progress: number, stage: string) {
  await workerJob(id, workerId);
  await exec('UPDATE render_jobs SET progress = ?, stage = ?, heartbeat_at = ? WHERE id = ?', Math.max(0, Math.min(99, Math.round(progress))), stage.slice(0, 80), now(), id);
}

export async function completeJob(id: string, workerId: string, outputKey: string, report: unknown) {
  const j = await workerJob(id, workerId);
  if (j.type === 'prepare') {
    await savePrepare(j, (report ?? {}) as PrepareResult);
    await exec("UPDATE render_jobs SET status = 'done', progress = 100, stage = 'Done', finished_at = ?, heartbeat_at = ? WHERE id = ?", now(), now(), id);
    return;
  }
  await exec("UPDATE render_jobs SET status = 'done', progress = 100, stage = 'Done', output_url = ?, report = ?, finished_at = ?, heartbeat_at = ? WHERE id = ?",
    outputKey, JSON.stringify(report), now(), now(), id);
}

export async function failJob(id: string, workerId: string, error: string) {
  const j = await workerJob(id, workerId);
  if (j.media_id) await exec("UPDATE media_analysis SET status = 'failed', error = ?, updated_at = ? WHERE media_id = ?", error.slice(0, 2000), now(), j.media_id);
  await exec("UPDATE render_jobs SET status = 'failed', error = ?, stage = 'Failed', finished_at = ? WHERE id = ?", error.slice(0, 2000), now(), id);
}

export async function workerOwnsJob(id: string, workerId: string) {
  await workerJob(id, workerId);
}
