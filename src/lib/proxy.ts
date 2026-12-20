import { useEditor } from '../store/editor';
import type { ProxyReply } from './proxy.worker';
import { adoptFile, fileFor } from './upload';

/**
 * Preview proxies. Each uploaded video gets a small copy made in a worker (see proxy.worker.ts);
 * the preview plays that, so scrubbing and playback stay smooth even with 4K phone footage.
 * Export never uses them: it reads `clip.videoUrl`, the original.
 */

let worker: Worker | null = null;
let broken = false;
let nextId = 0;
const waiting = new Map<number, { src: string; resolve: () => void }>();
/** Originals queued or being converted, so each is done once. */
const queued = new Set<string>();
let chain = Promise.resolve();

function start() {
  if (broken) return null;
  if (worker) return worker;
  if (typeof Worker === 'undefined' || typeof VideoEncoder === 'undefined') {
    broken = true;
    return null;
  }
  try {
    worker = new Worker(new URL('./proxy.worker.ts', import.meta.url), { type: 'module' });
  } catch (e) {
    console.warn('Preview proxies are unavailable:', e);
    broken = true;
    return null;
  }
  worker.onmessage = ({ data }: MessageEvent<ProxyReply>) => {
    const job = waiting.get(data.id);
    if (!job) return;
    const s = useEditor.getState();
    if ('progress' in data) {
      s.set({ proxyProgress: { ...s.proxyProgress, [job.src]: data.progress } });
      return;
    }
    waiting.delete(data.id);
    const { [job.src]: _, ...rest } = s.proxyProgress;
    if ('skip' in data) s.set({ proxyProgress: rest });
    else if ('done' in data) {
      const proxy = adoptFile(new File([data.done], 'proxy.mp4', { type: 'video/mp4' }));
      // The original may have been removed meanwhile.
      if (stillUsed(job.src)) s.set({ proxies: [...s.proxies.filter((p) => p.src !== job.src), { src: job.src, proxy }], proxyProgress: rest });
      else s.set({ proxyProgress: rest });
    } else {
      console.warn('No preview proxy, playing the original:', data.error);
      s.set({ proxyProgress: rest });
    }
    job.resolve();
  };
  worker.onerror = (e) => {
    console.warn('Preview proxy worker stopped:', e.message);
    broken = true;
    worker = null;
    for (const job of waiting.values()) job.resolve();
    waiting.clear();
    useEditor.getState().set({ proxyProgress: {} });
  };
  return worker;
}

function stillUsed(src: string) {
  const s = useEditor.getState();
  return s.media.some((m) => m.videoUrl === src) || s.clips.some((c) => c.videoUrl === src);
}

/**
 * Phones and tablets wait for the preview copy instead of playing the original: decoding full-size
 * phone footage while the copy is being made is what makes the editor stutter there.
 */
export const HOLD_FOR_PROXY = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** True while `url` is queued or being converted, so the preview should wait for its copy. */
export const proxyPending = (url: string | undefined, progress = useEditor.getState().proxyProgress) => !!url && progress[url] !== undefined;

function clearProgress(src: string) {
  const s = useEditor.getState();
  if (s.proxyProgress[src] === undefined) return;
  const { [src]: _, ...rest } = s.proxyProgress;
  s.set({ proxyProgress: rest });
}

/** Converts one original, after any already queued. One at a time keeps the encoder and memory free. */
function make(src: string) {
  if (queued.has(src) || broken) return;
  const file = fileFor(src);
  if (!file) return;
  queued.add(src);
  // Marked as waiting from the start, so the preview holds even while an earlier file converts.
  const s = useEditor.getState();
  s.set({ proxyProgress: { ...s.proxyProgress, [src]: 0 } });
  chain = chain.then(
    () =>
      new Promise<void>((resolve) => {
        const wk = start();
        if (!wk || !stillUsed(src)) {
          clearProgress(src);
          return resolve();
        }
        const id = ++nextId;
        waiting.set(id, { src, resolve });
        wk.postMessage({ id, file });
      }),
  );
}

/**
 * Resolves once no preview copy is being made. Other heavy work on a file (the background upload)
 * waits for it, so a phone isn't decoding, encoding and uploading the same video at once.
 */
export function proxiesIdle(): Promise<void> {
  return chain;
}

/** The URL the preview should play for `url`: its proxy once there is one. */
export function previewUrl(url: string | undefined, proxies = useEditor.getState().proxies) {
  if (!url) return url;
  for (const p of proxies) if (p.src === url) return p.proxy;
  return url;
}

/** Makes proxies for every uploaded video, now and whenever more are imported (or restored). */
export function startProxies() {
  const scan = () => {
    const s = useEditor.getState();
    const have = new Set(s.proxies.map((p) => p.src));
    for (const m of s.media) if (m.kind === 'video' && m.videoUrl?.startsWith('blob:') && !have.has(m.videoUrl)) make(m.videoUrl);
    // Forget proxies of files no longer in the project, so autosave stops keeping them.
    const kept = s.proxies.filter((p) => stillUsed(p.src));
    if (kept.length !== s.proxies.length) s.set({ proxies: kept });
  };
  scan();
  return useEditor.subscribe((s, was) => {
    if (s.media !== was.media || s.clips !== was.clips) scan();
    if (HOLD_FOR_PROXY && s.playing && Object.keys(s.proxyProgress).length) s.set({ playing: false });
  });
}
