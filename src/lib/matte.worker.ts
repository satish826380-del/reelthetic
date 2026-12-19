/// <reference lib="webworker" />
import { ImageSegmenter } from '@mediapipe/tasks-vision';

/**
 * Finds the person in a frame, off the main thread so the editor never waits on it.
 * Gets a small ImageBitmap, answers with an alpha mask the same size.
 */

const MODEL = '/models/selfie_segmenter.tflite';
// Copied into public/ by scripts/copy-assets.mjs.
const wasmLoaderPath = '/mediapipe/vision_wasm_internal.js';
const wasmBinaryPath = '/mediapipe/vision_wasm_internal.wasm';

let ready: Promise<ImageSegmenter | null> | null = null;

function segmenter() {
  ready ??= (async () => {
    const make = (delegate: 'GPU' | 'CPU') =>
      ImageSegmenter.createFromOptions(
        { wasmLoaderPath, wasmBinaryPath },
        {
          baseOptions: { modelAssetPath: MODEL, delegate },
          // The GPU path needs a canvas of its own here; there's no DOM to make one from.
          canvas: delegate === 'GPU' ? new OffscreenCanvas(1, 1) : undefined,
          runningMode: 'IMAGE',
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        },
      );
    try {
      return await make('GPU');
    } catch {
      try {
        return await make('CPU');
      } catch (e) {
        console.warn('Person cutout is unavailable:', e);
        return null;
      }
    }
  })();
  return ready;
}

interface Ask {
  id: number;
  /** Absent to just load the model. */
  frame?: ImageBitmap;
}

self.onmessage = async ({ data }: MessageEvent<Ask>) => {
  const s = await segmenter();
  if (!data.frame) return self.postMessage({ id: data.id, mask: null, ready: !!s });
  if (!s) {
    data.frame.close();
    return self.postMessage({ id: data.id, mask: null });
  }
  const result = s.segment(data.frame);
  try {
    const conf = result.confidenceMasks?.[0];
    if (!conf) return self.postMessage({ id: data.id, mask: null });
    const v = conf.getAsFloat32Array();
    const px = new Uint8ClampedArray(v.length * 4);
    for (let i = 0; i < v.length; i++) {
      // A gentle ramp keeps hair edges soft without letting the background bleed in.
      const a = Math.min(1, Math.max(0, (v[i] - 0.25) / 0.5));
      px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 255;
      px[i * 4 + 3] = a * a * (3 - 2 * a) * 255;
    }
    const mask = new ImageData(px, conf.width, conf.height);
    self.postMessage({ id: data.id, mask }, [px.buffer]);
  } finally {
    result.close();
    data.frame.close();
  }
};
