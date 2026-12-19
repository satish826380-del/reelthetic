import { useEffect, useRef } from 'react';
import { personMask } from '../lib/matte';
import { drawShot, pictureOf } from '../lib/shotFrame';
import { NEEDS_PERSON, drawStartFx, fxLength, type StartFxId } from '../lib/startFx';
import type { Clip } from '../types';

/** True while the opening effect is on screen. Parked at the very start, the reel shows its first frame instead. */
export const showsStartFx = (id: StartFxId | null | undefined, now: number, playing: boolean) => !!id && now < fxLength(id) && (playing || now >= 1 / 30);

/**
 * The reel's opening effect, drawn over the footage from its own picture for the first moments.
 * Covers the video underneath completely while it runs.
 */
export function StartFxLayer({ id, clip, local, now, w, h, find }: { id: StartFxId; clip: Clip; local: number; now: number; w: number; h: number; find: () => Element | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLCanvasElement | null>(null);
  const person = useRef<HTMLCanvasElement | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    const el = ref.current!;
    const W = el.width;
    const H = el.height;
    const image = pictureOf(find());
    // Not loaded yet: keep what's drawn, rather than flash black.
    if (!image) return;
    frame.current ??= document.createElement('canvas');
    const f = frame.current;
    if (f.width !== W || f.height !== H) {
      f.width = W;
      f.height = H;
    }
    drawShot(f.getContext('2d')!, image, clip, local, W, H);
    drawStartFx(el.getContext('2d')!, id, f, now, W, H, person.current);
    // The Flash effect needs the speaker: found a frame behind, which doesn't show.
    if (NEEDS_PERSON.includes(id) && !busy.current) {
      busy.current = true;
      void personMask(f, W, H)
        .then((m) => {
          if (m) person.current = m;
        })
        .finally(() => {
          busy.current = false;
        });
    }
  });

  return <canvas ref={ref} width={w * 2} height={h * 2} aria-hidden className="pointer-events-none absolute inset-0 size-full" />;
}
