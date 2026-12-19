import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { clipsBetween } from '../../lib/clips';
import { timecode } from '../../lib/utils';
import { useDuration, useEditor } from '../../store/editor';
import type { TrackType } from '../../types';
import { Clip } from './Clip';
import { Ruler } from './Ruler';
import { clockTime, onClock } from '../../lib/clock';

const LANES: Record<TrackType, number> = { text: 34, video: 44, audio: 28, fx: 24 };

/**
 * Timeline for small screens. The playhead stays in the middle and the clips
 * slide under it: swipe to scrub, pinch to zoom, tap a clip to edit it.
 */
export function PhoneTimeline() {
  const scroller = useRef<HTMLDivElement>(null);
  const clips = useEditor((s) => s.clips);
  const tracks = useEditor((s) => s.tracks);
  const zoom = useEditor((s) => s.zoom);
  const total = useDuration();
  const { set, seek, select, step, setZoom } = useEditor.getState();

  /** Lines the clips up with the playhead. The result is remembered so our own scrolling isn't read as a swipe. */
  const own = useRef(0);
  const sync = useCallback(() => {
    const el = scroller.current;
    if (!el?.clientWidth) return;
    const x = clockTime() * useEditor.getState().zoom;
    if (Math.abs(el.scrollLeft - x) > 1) el.scrollLeft = x;
    own.current = el.scrollLeft;
  }, []);

  useLayoutEffect(() => {
    const el = scroller.current!;
    // The razor is a mouse tool; here clips are split from the bar below.
    set({ tool: 'select' });
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, [set, sync]);

  // Follows the playhead by scrolling directly, without redrawing the timeline every frame.
  useLayoutEffect(sync, [sync, zoom, total]);
  useEffect(() => onClock(sync), [sync]);

  const onScroll = () => {
    const el = scroller.current;
    // Hiding the timeline for a sheet can reset scrollLeft. Only visible scrolls are scrubs.
    if (!el?.clientWidth || document.documentElement.dataset.sheet) return;
    const x = el.scrollLeft;
    if (Math.abs(x - own.current) <= 1) return;
    own.current = x;
    set({ playing: false });
    seek(x / useEditor.getState().zoom);
  };

  // Pinch to zoom, and let a vertical mouse wheel scrub.
  useEffect(() => {
    const el = scroller.current!;
    let gap = 0;
    const spread = (e: TouchEvent) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const onStart = (e: TouchEvent) => {
      if (e.touches.length === 2) gap = spread(e);
    };
    const onMove = (e: TouchEvent) => {
      if (e.touches.length !== 2 || !gap) return;
      e.preventDefault();
      const now = spread(e);
      setZoom(useEditor.getState().zoom * (now / gap));
      gap = now;
    };
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) setZoom(useEditor.getState().zoom * Math.exp(-e.deltaY * 0.003));
      else el.scrollLeft += e.deltaX || e.deltaY;
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: false });
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('wheel', onWheel);
    };
  }, [setZoom]);

  /** Mouse dragging, for narrow desktop windows. Touch scrolls by itself. */
  const drag = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' || e.button !== 0 || (e.target as HTMLElement).closest('[data-clip]')) return;
    e.preventDefault();
    const el = scroller.current!;
    const from = el.scrollLeft + e.clientX;
    const onMove = (ev: PointerEvent) => (el.scrollLeft = from - ev.clientX);
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const width = total * zoom;
  // Half a phone width plus overscan. Keep a captured clip mounted during a long drag.
  const bucket = useEditor((s) => Math.floor(s.playhead * s.zoom / 256));
  const selected = useEditor((s) => s.selectedId);
  const visible = clipsBetween(clips, (bucket * 256 - 512) / zoom, (bucket * 256 + 768) / zoom);
  const held = selected && clips.find((c) => c.id === selected);
  if (held && !visible.includes(held)) visible.push(held);
  const lanes = tracks.filter((t) => clips.some((c) => c.track === t.id));

  return (
    <section aria-label="Timeline" className="relative -mx-2 shrink-0 border-y border-line bg-panel/60">
      <div
        ref={scroller}
        onScroll={onScroll}
        onPointerDown={drag}
        onClick={(e) => !(e.target as HTMLElement).closest('[data-clip]') && select(null)}
        className="no-scrollbar cursor-grab touch-pan-x select-none overflow-x-auto overflow-y-hidden overscroll-x-contain pb-2.5 active:cursor-grabbing"
      >
        {/* Half a screen of room at each end lets the first and last frames reach the playhead. */}
        <div style={{ width: `calc(100% + ${width}px)`, paddingInline: '50%' }}>
          <Ruler zoom={zoom} seconds={total} />
          <div className="space-y-1.5 pt-1.5">
            {lanes.map((t) => (
              <div key={t.id} role="group" aria-label={`${t.name} track`} className="relative" style={{ height: LANES[t.id], opacity: t.hidden || t.muted ? 0.35 : 1 }}>
                {visible.map((c) => c.track === t.id && <Clip key={c.id} clip={c} height={LANES[t.id]} />)}
              </div>
            ))}
          </div>
        </div>
      </div>
      <Readout total={total} step={step} />
    </section>
  );
}

/** The fixed playhead and its time: the only part that changes every frame. */
function Readout({ total, step }: { total: number; step: (by: number) => void }) {
  const playhead = useEditor((s) => s.playhead);
  return (
    <>
      <span aria-hidden className="tnum pointer-events-none absolute left-1/2 top-[3px] z-[26] -translate-x-1/2 rounded-full bg-accent px-2 text-2xs font-semibold text-accent-ink">
        {timecode(playhead)}
      </span>
      <div
        role="slider"
        tabIndex={0}
        aria-label="Playhead"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={playhead}
        aria-valuetext={timecode(playhead)}
        onKeyDown={(e) => {
          if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
          e.preventDefault();
          step((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1));
        }}
        className="pointer-events-none absolute inset-y-0 left-1/2 z-[25] w-[2px] -translate-x-1/2 rounded-full bg-accent"
      />
    </>
  );
}
