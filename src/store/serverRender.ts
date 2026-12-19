import { create } from 'zustand';
import { timelineFromEditor } from '../lib/timeline/fromEditor';
import { parseTimeline } from '../lib/timeline/schema';
import { timelineToEditor, type TimelineHeader } from '../lib/timeline/toEditor';
import { fileFor } from '../lib/upload';
import { useEditor } from './editor';
import { useJobs } from './jobs';

/**
 * Renders on the render worker: makes (once) a server project for this editor project, uploads the
 * source videos it hasn't uploaded yet, saves the edit as a timeline version, queues a render and
 * follows it until the MP4 is ready. The editor stays usable meanwhile.
 */

export interface RenderReport {
  duration_s: number;
  resolution: string;
  fps: number;
  integrated_lufs: number | null;
  true_peak_dbtp: number | null;
  cuts_per_min: number;
  median_shot_s: number;
  mean_luma: number;
  contrast: number;
  saturation: number;
  warmth_rb: number;
  size_bytes: number;
  warnings: string[];
}

interface Render {
  id: string;
  type: 'preview' | 'final';
  status: 'queued' | 'running' | 'done' | 'failed';
  progress: number;
  stage: string;
  output_url: string | null;
  report: RenderReport | null;
  error: string | null;
}

type State =
  | { phase: 'idle' }
  | { phase: 'preparing'; stage: string; progress: number | null }
  | { phase: 'rendering'; render: Render; warnings: string[] }
  | { phase: 'done'; render: Render; warnings: string[] }
  | { phase: 'failed'; message: string };

/** The server's analysis of one uploaded video (Phase 3 prepare job), as a short summary. */
export interface Analysis {
  media_id: string;
  status: 'queued' | 'running' | 'done' | 'failed';
  progress: number;
  stage: string;
  error: string | null;
  warnings: string[];
  words: number | null;
  language: string | null;
  pauses: number | null;
  face_coverage: number | null;
  thumbnails: number;
  mask: boolean;
}

export interface Loaded {
  version: number;
  author?: string;
  note?: string;
}

interface ServerRenderState {
  state: State;
  analyses: Record<string, Analysis>;
  /** The timeline version the editor holds (loaded or last saved). */
  loaded: Loaded | null;
  /** Sound library file URL → sfx id, for sound clips. */
  sfxIds: Record<string, string>;
  /** Puts a saved timeline (latest, or `version`) into the editor, as one undo step. */
  loadTimeline: (version?: number) => Promise<string[]>;
  /** Saves the editor's timeline as a new version without rendering. */
  saveTimeline: (note?: string) => Promise<number>;
  start: (type: 'preview' | 'final') => Promise<void>;
  reset: () => void;
}

const LINK = 'reelthetic:server-project';

interface Link {
  projectId: string;
  /** Uploaded files, by name/size/date (blob URLs change on every reload). */
  uploads: Record<string, string>;
  /** The loaded timeline's other fields (preset, grade, music, loudness), kept when the edit is saved again. */
  header?: TimelineHeader | null;
}

const readLink = (): Link | null => {
  try {
    return JSON.parse(localStorage.getItem(LINK) ?? 'null');
  } catch {
    return null;
  }
};
const writeLink = (l: Link) => localStorage.setItem(LINK, JSON.stringify(l));
const fileKey = (f: File) => `${f.name}|${f.size}|${f.lastModified}`;

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'content-type': 'application/json', ...(init?.headers ?? {}) } });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((body as { error?: string }).error ?? `Server error ${res.status}`);
  return body as T;
}

/** The server project this editor session is linked to, made on first use. */
async function ensureLink(): Promise<Link> {
  let link = readLink();
  if (link) {
    const ok = await fetch(`/api/projects/${link.projectId}`).then((r) => r.ok).catch(() => false);
    if (!ok) link = null;
  }
  if (!link) {
    const { project } = await call<{ project: { id: string } }>('/api/projects', { method: 'POST', body: JSON.stringify({ title: useEditor.getState().projectName }) });
    link = { projectId: project.id, uploads: {} };
    writeLink(link);
  }
  return link;
}

export interface StyleSummary {
  style_id: string;
  version: number;
  name: string;
  description: string;
  preview_image_url: string | null;
  preview_video_url: string | null;
}

/** The editing styles and the one chosen for this project. */
export const useProjectStyle = create<{
  styles: StyleSummary[] | null;
  styleId: string | null;
  error: string | null;
  load: () => Promise<void>;
  choose: (id: string | null) => Promise<void>;
}>()((set, get) => ({
  styles: null,
  styleId: null,
  error: null,
  load: async () => {
    try {
      const [{ styles }, link] = await Promise.all([call<{ styles: StyleSummary[] }>('/api/styles'), Promise.resolve(readLink())]);
      let styleId: string | null = null;
      if (link) {
        const r = await fetch(`/api/projects/${link.projectId}`);
        if (r.ok) styleId = ((await r.json()) as { project: { style_id: string | null } }).project.style_id;
      }
      set({ styles, styleId, error: null });
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },
  choose: async (id) => {
    const before = get().styleId;
    set({ styleId: id, error: null });
    try {
      const link = await ensureLink();
      await call(`/api/projects/${link.projectId}`, { method: 'PATCH', body: JSON.stringify({ style_id: id }) });
    } catch (e) {
      set({ styleId: before, error: (e as Error).message });
    }
  },
}));

/** Uploads one file with progress (fetch can't report upload progress). */
function upload(projectId: string, file: File, onProgress: (p: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const x = new XMLHttpRequest();
    const lang = useJobs.getState().language;
    const language = ['auto', 'hi', 'en', 'hinglish'].includes(lang) ? lang : 'auto';
    x.open('POST', `/api/projects/${projectId}/media?name=${encodeURIComponent(file.name)}&language=${language}`);
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      try {
        const body = JSON.parse(x.responseText);
        if (x.status >= 300) reject(new Error(body.error ?? `Upload failed (${x.status})`));
        else resolve(body.media.id as string);
      } catch {
        reject(new Error(`Upload failed (${x.status})`));
      }
    };
    x.onerror = () => reject(new Error('Upload failed. Is the app server running?'));
    x.send(file);
  });
}

let timer: ReturnType<typeof setTimeout> | undefined;
const watching = new Set<string>();

/** Follows each video's analysis until it finishes. */
function watchAnalysis(mediaId: string) {
  if (watching.has(mediaId)) return;
  watching.add(mediaId);
  const tick = async () => {
    try {
      const { analysis } = await call<{ analysis: Analysis }>(`/api/media/${mediaId}/analysis?summary=1`);
      useServerRender.setState((s) => ({ analyses: { ...s.analyses, [mediaId]: analysis } }));
      if (analysis.status === 'done' || analysis.status === 'failed') return void watching.delete(mediaId);
    } catch {
      // Try again shortly.
    }
    setTimeout(tick, 2000);
  };
  void tick();
}

export const useServerRender = create<ServerRenderState>()((set, get) => ({
  state: { phase: 'idle' },
  analyses: {},
  loaded: null,
  sfxIds: {},
  loadTimeline: async (version) => {
    const link = readLink();
    if (!link) throw new Error('This editor isn’t linked to a server project yet.');
    const [proj, tl, lib] = await Promise.all([
      call<{ media: { id: string; name: string; url: string; info: { duration?: number } | null }[] }>(`/api/projects/${link.projectId}`),
      call<{ version: number; timeline: unknown; author?: string; note?: string }>(`/api/projects/${link.projectId}/timeline${version ? `?version=${version}` : ''}`),
      call<{ sfx: { id: string; name: string; duration_s: number; file_url: string }[] }>('/api/sfx'),
    ]);
    if (!tl.timeline) throw new Error('This project has no saved timeline yet.');
    const parsed = parseTimeline(tl.timeline);
    if (!parsed.ok) throw new Error(`The saved timeline is invalid:\n${parsed.errors.slice(0, 5).join('\n')}`);
    const media = new Map(proj.media.map((m) => [m.id, { url: m.url, duration: m.info?.duration ?? 0, name: m.name }]));
    const sfx = new Map(lib.sfx.map((x) => [x.id, { url: x.file_url, duration_s: x.duration_s, name: x.name }]));
    const { clips, header, aspect, warnings } = timelineToEditor(parsed.timeline, { media: (id) => media.get(id), sfx: (id) => sfx.get(id) });
    const ed = useEditor.getState();
    useEditor.setState({ clips, aspect, past: [...ed.past.slice(-99), ed.clips], future: [], selectedId: null, playhead: 0, playing: false });
    writeLink({ ...link, header });
    set({ loaded: { version: tl.version, author: tl.author, note: tl.note }, sfxIds: Object.fromEntries(lib.sfx.map((x) => [x.file_url, x.id])) });
    return warnings;
  },
  saveTimeline: async (note) => {
    const link = await ensureLink();
    const { clips, aspect } = useEditor.getState();
    const { timeline, warnings } = timelineFromEditor(clips, aspect, () => undefined, link.header, (url) => get().sfxIds[url]);
    if (!timeline.shots?.length) throw new Error(warnings[0] ?? 'There’s nothing on the timeline to save.');
    const { version } = await call<{ version: number }>(`/api/projects/${link.projectId}/timeline`, { method: 'PUT', body: JSON.stringify({ timeline, note: note ?? 'Edited in the editor' }) });
    set({ loaded: { version, author: 'user', note } });
    return version;
  },
  reset: () => {
    clearTimeout(timer);
    set({ state: { phase: 'idle' } });
  },
  start: async (type) => {
    const s = get().state;
    if (s.phase === 'preparing' || s.phase === 'rendering') return;
    clearTimeout(timer);
    try {
      set({ state: { phase: 'preparing', stage: 'Connecting', progress: null } });
      const { clips, aspect } = useEditor.getState();
      const link = await ensureLink();
      const urls = [...new Set(clips.filter((c) => c.track === 'video' && c.videoUrl && !c.scene).map((c) => c.videoUrl!))];
      const ids = new Map<string, string>();
      for (const [i, url] of urls.entries()) {
        const file = fileFor(url);
        if (!file) continue;
        const key = fileKey(file);
        if (!link.uploads[key]) {
          const label = urls.length > 1 ? `Uploading video ${i + 1} of ${urls.length}` : 'Uploading your video';
          link.uploads[key] = await upload(link.projectId, file, (p) => set({ state: { phase: 'preparing', stage: label, progress: p } }));
          writeLink(link);
        }
        ids.set(url, link.uploads[key]);
        watchAnalysis(link.uploads[key]);
      }
      const { timeline, warnings } = timelineFromEditor(clips, aspect, (url) => ids.get(url), link.header, (url) => get().sfxIds[url]);
      if (!timeline.shots?.length) throw new Error('There’s no uploaded footage on the timeline to render.');
      set({ state: { phase: 'preparing', stage: 'Saving the edit', progress: null } });
      await call(`/api/projects/${link.projectId}/timeline`, { method: 'PUT', body: JSON.stringify({ timeline, note: `Saved from the editor for a ${type} render` }) });
      const { render } = await call<{ render: Render }>(`/api/projects/${link.projectId}/renders`, { method: 'POST', body: JSON.stringify({ type }) });
      set({ state: { phase: 'rendering', render, warnings } });
      const poll = async () => {
        try {
          const { render: r } = await call<{ render: Render }>(`/api/renders/${render.id}`);
          if (r.status === 'done') {
            set({ state: { phase: 'done', render: r, warnings } });
            return;
          }
          if (r.status === 'failed') {
            set({ state: { phase: 'failed', message: r.error ?? 'The render failed.' } });
            return;
          }
          set({ state: { phase: 'rendering', render: r, warnings } });
        } catch {
          // Keep trying: the app server may be restarting.
        }
        timer = setTimeout(poll, 1000);
      };
      timer = setTimeout(poll, 800);
    } catch (e) {
      set({ state: { phase: 'failed', message: e instanceof Error ? e.message : String(e) } });
    }
  },
}));
