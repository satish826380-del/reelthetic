/**
 * Motion-graphics jobs, run on the server (/api/mg/jobs). Kept in a store so the job keeps
 * going, and its progress shows, while the user switches tabs.
 */
import { create } from 'zustand';
import type { MotionStyle } from '../lib/motionStyles';
import type { AspectRatio } from '../types';
import { fileFor, readVideo } from '../lib/upload';
import { useEditor } from './editor';

export type MotionStage = 'uploading' | 'queued' | 'extracting' | 'transcribing' | 'planning' | 'rendering' | 'compositing' | 'applying' | 'done' | 'failed';
export type MotionLanguage = 'auto' | 'hi' | 'en';

export interface MotionJob {
  id: string | null;
  stage: MotionStage;
  progress: number;
  fileName: string;
  source: string;
  style: MotionStyle;
  moments?: { start: number; end: number }[];
  error?: string;
  fallback?: boolean;
  planErrors?: string[];
  effects?: number;
}

export const STAGE_LABELS: Record<MotionStage, string> = {
  uploading: 'Uploading',
  queued: 'Waiting for the renderer',
  extracting: 'Taking out the audio',
  transcribing: 'Transcribing',
  planning: 'Choosing the effects',
  rendering: 'Drawing the motion graphics',
  compositing: 'Putting it together',
  applying: 'Loading preview',
  done: 'Done',
  failed: 'Failed',
};

interface State {
  language: MotionLanguage;
  job: MotionJob | null;
  maxSeconds: number;
  setLanguage: (l: MotionLanguage) => void;
  start: (source: string, seconds: number, style: MotionStyle) => Promise<void>;
  clear: () => void;
}

export const useMotion = create<State>((set, get) => ({
  language: 'auto',
  job: null,
  maxSeconds: 180,
  setLanguage: (language) => set({ language }),
  clear: () => set({ job: null }),

  async start(source, seconds, style) {
    const { notify } = useEditor.getState();
    if (get().job) return;
    const file = fileFor(source);
    if (!file || !/\.(mp4|mov|webm)$/i.test(file.name)) return notify('Import an MP4, MOV or WebM video first');
    if (seconds > get().maxSeconds + 0.5) return notify('Video exceeds the motion graphics limit of ' + get().maxSeconds + ' seconds');
    const base = { source, style, fileName: file.name };
    const uploading = (progress: number) => set({ job: { ...base, id: null, stage: 'uploading', progress } });
    uploading(0);
    try {
      const aspect = useEditor.getState().aspect;
      const id = await send(file, get().language, style, aspect, uploading);
      set({ job: { ...base, id, stage: 'queued', progress: 0 } });
      let failures = 0;
      while (get().job?.id === id) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const next: MotionJob | null = await fetch('/api/mg/jobs/' + id, { cache: 'no-store', signal: AbortSignal.timeout(15000) })
          .then((r) => r.ok ? r.json() : null).catch(() => null);
        if (get().job?.id !== id) return;
        if (!next) {
          if (++failures >= 5) throw new Error('Lost contact with the renderer. Please try again.');
          continue;
        }
        failures = 0;
        const job = { ...next, ...base };
        if (job.stage !== 'done') {
          set({ job });
          if (job.stage === 'failed') { notify('Motion graphics failed. Open Style for details.'); return; }
          continue;
        }
        set({ job: { ...job, stage: 'applying' } });
        const result = await fetch('/api/mg/jobs/' + id + '/video');
        if (!result.ok) throw new Error('Could not load the finished video.');
        const rendered = await readVideo(new File([await result.blob()], 'motion.mp4', { type: 'video/mp4' }));
        if (get().job?.id !== id) return;
        const applied = useEditor.getState().applyMotion(source, { url: rendered.videoUrl, style, moments: job.moments ?? [], showCaptions: true, aspect });
        set({ job: { ...job, error: applied ? undefined : 'The original is locked, missing or trimmed past the graphics. Download the full render below.' } });
        notify(applied ? 'Motion graphics applied. Press play to preview.' : 'Full render available in Style');
        return;
      }
    } catch (error) {
      set({ job: { ...base, id: null, stage: 'failed', progress: 0, error: (error as Error).message } });
      notify('Motion graphics failed. Open Style for details.');
    }
  },
}));

// The server's upload limit.
if (typeof window !== 'undefined')
  fetch('/api/mg/jobs').then((r) => (r.ok ? r.json() : null)).then((c) => c && useMotion.setState({ maxSeconds: c.maxSeconds })).catch(() => {});

/** Uploads with progress (fetch can't report upload progress). */
function send(file: File, language: string, style: MotionStyle, aspect: AspectRatio, onProgress: (p: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `/api/mg/jobs?${new URLSearchParams({ name: file.name, language, style, aspect })}`);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    xhr.onload = () => {
      let body: { id?: string; error?: string } = {};
      try { body = JSON.parse(xhr.responseText); } catch { /* not JSON */ }
      if (xhr.status < 300 && body.id) resolve(body.id);
      else reject(new Error(body.error ?? `Upload failed (${xhr.status}).`));
    };
    xhr.onerror = () => reject(new Error('The upload failed. Check the connection and try again.'));
    xhr.send(file);
  });
}
