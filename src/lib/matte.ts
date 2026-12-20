/**
 * Finds the person in a frame, so hero words can sit behind them.
 * MediaPipe's selfie segmenter (250 KB), bundled with the app, runs in a worker:
 * frames never leave the device, and the editor never waits on it.
 */

/** Width the frame is shrunk to before it's read. The model works at 256 px anyway. */
const SMALL = 256;

let worker: Worker | null = null;
let small: HTMLCanvasElement | null = null;
let broken = false;
let nextId = 0;
const waiting = new Map<number, (mask: ImageData | null) => void>();

function start() {
  if (broken) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL('./matte.worker.ts', import.meta.url), { type: 'module' });
  } catch (e) {
    console.warn('Person cutout is unavailable:', e);
    broken = true;
    return null;
  }
  worker.onmessage = ({ data }: MessageEvent<{ id: number; mask: ImageData | null; ready?: boolean }>) => {
    if (data.id === -1) {
      if (!data.ready) broken = true;
      loaded?.(!!data.ready);
      return;
    }
    waiting.get(data.id)?.(data.mask);
    waiting.delete(data.id);
  };
  worker.onerror = (e) => {
    console.warn('Person cutout stopped:', e.message);
    broken = true;
    worker = null;
    loaded?.(false);
    for (const done of waiting.values()) done(null);
    waiting.clear();
  };
  return worker;
}

let loaded: ((ok: boolean) => void) | null = null;
let warming: Promise<boolean> | null = null;

/** Starts loading the model early, so the first cutout isn't late. True once it can find people. */
export function warmMatte(): Promise<boolean> {
  return (warming ??= new Promise<boolean>((resolve) => {
    loaded = resolve;
    const wk = start();
    if (!wk) return resolve(false);
    wk.postMessage({ id: -1 });
  }));
}

/** True when there's no model to find the person with, so words can't go behind them. */
export const matteBroken = () => broken;

/**
 * A mask of the person in `frame`: white where they are, clear elsewhere, at low resolution.
 * Null when there's no model. Scale it up to the frame when you draw it; the softness hides the steps.
 */
export async function personMask(frame: CanvasImageSource, w: number, h: number): Promise<HTMLCanvasElement | null> {
  const wk = start();
  if (!wk) return null;
  // Copied now, so a frame that changes meanwhile can't mix in. One canvas is reused for every frame.
  small ??= document.createElement('canvas');
  const height = Math.max(1, Math.round((SMALL * h) / w));
  if (small.width !== SMALL || small.height !== height) {
    small.width = SMALL;
    small.height = height;
  }
  small.getContext('2d')!.drawImage(frame, 0, 0, small.width, small.height);
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(small);
  } catch {
    broken = true;
    return null;
  }
  if (broken) {
    bitmap.close();
    return null;
  }
  const id = nextId++;
  const data = await new Promise<ImageData | null>((resolve) => {
    waiting.set(id, resolve);
    wk.postMessage({ id, frame: bitmap }, [bitmap]);
  });
  if (!data) return null;
  const mask = document.createElement('canvas');
  mask.width = data.width;
  mask.height = data.height;
  mask.getContext('2d')!.putImageData(data, 0, 0);
  return mask;
}

/** Phones and tablets: fewer cutouts a second while playing, so the preview keeps its frame rate. */
export const MATTE_FPS = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 8 : 15;

let cut: HTMLCanvasElement | null = null;

/** Draws just the person from `frame` (a W × H canvas) over `c`, using `mask`. */
export function drawPerson(c: CanvasRenderingContext2D, frame: CanvasImageSource, mask: HTMLCanvasElement, W: number, H: number) {
  cut ??= document.createElement('canvas');
  if (cut.width !== W || cut.height !== H) {
    cut.width = W;
    cut.height = H;
  }
  const k = cut.getContext('2d')!;
  k.globalCompositeOperation = 'source-over';
  k.clearRect(0, 0, W, H);
  k.drawImage(frame, 0, 0, W, H);
  k.globalCompositeOperation = 'destination-in';
  k.imageSmoothingQuality = 'high';
  k.drawImage(mask, 0, 0, W, H);
  c.drawImage(cut, 0, 0);
}
