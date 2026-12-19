import { end } from '../../lib/clips';
import { useEditor } from '../../store/editor';
import type { Clip } from '../../types';

const SNAP_PX = 8;

function targets(exceptId: string) {
  const { clips, playhead } = useEditor.getState();
  return [0, playhead, ...clips.filter((c) => c.id !== exceptId).flatMap((c) => [c.start, end(c)])];
}

/** Nearest snap target within reach of `t`, or null. */
function nearest(t: number, points: number[]): number | null {
  const reach = SNAP_PX / useEditor.getState().zoom;
  let best: number | null = null;
  for (const p of points) if (Math.abs(p - t) <= reach && (best === null || Math.abs(p - t) < Math.abs(best - t))) best = p;
  return best;
}

/** Snap a single edge. Also shows the guide line. */
export function snapTime(t: number, exceptId: string): number {
  const { snapping, set } = useEditor.getState();
  if (!snapping) return t;
  const hit = nearest(t, targets(exceptId));
  set({ snapLine: hit });
  return hit ?? t;
}

/** Snap a whole clip by whichever of its edges is closer to a target. */
export function snapMove(clip: Clip, start: number): number {
  const { snapping, set } = useEditor.getState();
  if (!snapping) return start;
  const points = targets(clip.id);
  const left = nearest(start, points);
  const right = nearest(start + clip.duration, points);
  const dl = left === null ? Infinity : Math.abs(left - start);
  const dr = right === null ? Infinity : Math.abs(right - start - clip.duration);
  if (dl === Infinity && dr === Infinity) {
    set({ snapLine: null });
    return start;
  }
  set({ snapLine: dl <= dr ? left : right });
  return dl <= dr ? left! : right! - clip.duration;
}
