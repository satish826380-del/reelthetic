import type { Clip } from '../types';
import { place } from './captions';
import { transformAt } from './clips';

/** The image to copy a shot's picture from, once it has one: a playing <video> or a drawn scene. */
export function pictureOf(el: Element | null): HTMLVideoElement | HTMLCanvasElement | null {
  if (el instanceof HTMLVideoElement) return el.readyState >= 2 ? el : null;
  return el instanceof HTMLCanvasElement ? el : null;
}

/** Draws a shot onto `fc` (W × H) as it looks on screen: cropped to fill, moved and scaled as keyframed. */
export function drawShot(fc: CanvasRenderingContext2D, image: HTMLVideoElement | HTMLCanvasElement, clip: Clip, local: number, W: number, H: number) {
  fc.fillStyle = '#000';
  fc.fillRect(0, 0, W, H);
  const t = transformAt(clip, local);
  fc.save();
  place(fc, t, W, H);
  fc.globalAlpha = t.opacity;
  fc.translate(-W / 2, -H / 2);
  const iw = image instanceof HTMLVideoElement ? image.videoWidth : image.width;
  const ih = image instanceof HTMLVideoElement ? image.videoHeight : image.height;
  const k = Math.max(W / iw, H / ih);
  fc.drawImage(image, (W - iw * k) / 2, (H - ih * k) / 2, iw * k, ih * k);
  fc.restore();
}
