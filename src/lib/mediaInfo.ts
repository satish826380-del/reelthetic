import { useSyncExternalStore } from 'react';
import type { MediaReply, MediaRequest } from './media.worker';
import { fileFor } from './upload';

/**
 * Waveform peaks and filmstrip stills for uploaded files, worked out in a worker (media.worker.ts)
 * the first time a clip on the timeline asks, then kept for the session.
 */

export interface Peaks {
  /** 0-1, `perSecond` values per second of source. */
  peaks: Float32Array;
  perSecond: number;
}
export interface Thumbs {
  /** One still every `every` seconds of source, from the start. */
  thumbs: ImageBitmap[];
  every: number;
}

const PER_SECOND = 50;
const THUMB_EVERY = 1;
const THUMB_HEIGHT = 72;

let worker: Worker | null = null;
let broken = false;
let nextId = 0;
const waiting = new Map<number, (r: MediaReply) => void>();
const results = new Map<string, Peaks | Thumbs | null>();
const asked = new Set<string>();
const listeners = new Set<() => void>();
let queue = Promise.resolve();

function start() {
  if (broken) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./media.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    broken = true;
    return null;
  }
  worker.onmessage = ({ data }: MessageEvent<MediaReply>) => {
    waiting.get(data.id)?.(data);
    waiting.delete(data.id);
  };
  worker.onerror = () => {
    broken = true;
    worker = null;
    for (const done of waiting.values()) done({ id: -1, error: 'worker stopped' });
    waiting.clear();
  };
  return worker;
}

type Ask = MediaRequest extends infer R ? (R extends { id: number } ? Omit<R, 'id'> : never) : never;

function ask(key: string, req: Ask) {
  if (asked.has(key)) return;
  asked.add(key);
  // One job at a time: decoding several long files at once would compete with playback.
  queue = queue.then(
    () =>
      new Promise<void>((resolve) => {
        const wk = start();
        if (!wk) return resolve();
        const id = ++nextId;
        waiting.set(id, (r) => {
          results.set(key, 'error' in r ? null : 'peaks' in r ? { peaks: r.peaks, perSecond: r.perSecond } : { thumbs: r.thumbs, every: r.every });
          listeners.forEach((l) => l());
          resolve();
        });
        wk.postMessage({ ...req, id } as MediaRequest);
      }),
  );
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Real waveform peaks for the file at `url`, once ready. Undefined until then, or when it can't be read. */
export function usePeaks(url: string | undefined): Peaks | undefined {
  const key = `peaks:${url}`;
  const file = url ? fileFor(url) : undefined;
  if (file) ask(key, { kind: 'peaks', file, perSecond: PER_SECOND });
  return useSyncExternalStore(subscribe, () => (results.get(key) as Peaks | null) ?? undefined, () => undefined);
}

/** A still every second of the video at `url`, once ready. */
export function useThumbs(url: string | undefined): Thumbs | undefined {
  const key = `thumbs:${url}`;
  const file = url ? fileFor(url) : undefined;
  if (file) ask(key, { kind: 'thumbs', file, every: THUMB_EVERY, height: THUMB_HEIGHT });
  return useSyncExternalStore(subscribe, () => (results.get(key) as Thumbs | null) ?? undefined, () => undefined);
}
