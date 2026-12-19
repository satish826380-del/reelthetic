import { FoldHorizontal, Magnet, MousePointer2, Scissors, SlidersHorizontal, SquareSplitHorizontal, Trash2, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clamp } from '../../lib/utils';
import { ZOOM, useDuration, useEditor } from '../../store/editor';
import { sizes } from '../../theme/tokens';
import type { TrackType } from '../../types';
import { Clock, PlayControls } from '../Transport';
import { IconButton } from '../ui/IconButton';
import { Range } from '../ui/Slider';
import { Playhead } from './Playhead';
import { Ruler } from './Ruler';
import { Track } from './Track';
import { onClock } from '../../lib/clock';

const TOOLBAR = 46;
const MIN_HEIGHT = 150;
const TAIL_SECONDS = 8;
/** Relative lane heights at the default panel size. */
const LANES: Record<TrackType, number> = { text: 28, video: 46, audio: 32, fx: 28 };
const LANES_TOTAL = Object.values(LANES).reduce((a, b) => a + b, 0);

export function Timeline() {
  const [height, setHeight] = useState<number>(sizes.timeline);
  const [viewWidth, setViewWidth] = useState(0);
  const headerWidth = sizes.trackHeader;
  const scroller = useRef<HTMLDivElement>(null);
  const tracks = useEditor((s) => s.tracks);
  const zoom = useEditor((s) => s.zoom);
  const snapLine = useEditor((s) => s.snapLine);
  const total = useDuration();

  // Lanes grow with the panel, and scroll once it is too short for them.
  const scale = clamp((height - TOOLBAR - sizes.ruler - 8) / LANES_TOTAL, 1, 2.4);
  const seconds = Math.max(total + TAIL_SECONDS, (viewWidth - headerWidth) / zoom);

  const timeAt = useCallback((clientX: number) => {
    const el = scroller.current!;
    return (clientX - el.getBoundingClientRect().left + el.scrollLeft - headerWidth) / useEditor.getState().zoom;
  }, [headerWidth]);

  useLayoutEffect(() => {
    const el = scroller.current!;
    const ro = new ResizeObserver(() => setViewWidth(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep the panel inside short windows.
  useEffect(() => {
    const fit = () => setHeight((h) => clamp(h, MIN_HEIGHT, maxHeight()));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  // Zoom around the playhead so it stays put on screen.
  const lastZoom = useRef(zoom);
  useLayoutEffect(() => {
    const el = scroller.current!;
    const at = useEditor.getState().playhead;
    el.scrollLeft += at * (zoom - lastZoom.current);
    lastZoom.current = zoom;
  }, [zoom]);

  // Follow the playhead while playing.
  useEffect(
    () =>
      onClock((t) => {
        const s = useEditor.getState();
        if (!s.playing) return;
        const el = scroller.current!;
        const x = t * s.zoom;
        const view = el.clientWidth - headerWidth;
        if (x < el.scrollLeft || x > el.scrollLeft + view - 40) el.scrollLeft = Math.max(0, x - 40);
      }),
    [headerWidth],
  );

  // Ctrl/Cmd + wheel zooms. Needs a non-passive listener to stop page zoom.
  useEffect(() => {
    const el = scroller.current!;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const s = useEditor.getState();
      s.setZoom(s.zoom * Math.exp(-e.deltaY * 0.003));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const scrub = useCallback(
    (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      const s = useEditor.getState();
      s.set({ playing: false });
      s.seek(timeAt(e.clientX));
      const onMove = (ev: PointerEvent) => s.seek(timeAt(ev.clientX));
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    },
    [timeAt],
  );

  const pick = (e: React.MouseEvent) => {
    const el = e.target as HTMLElement;
    if (e.button !== 0 || !el.closest('[data-lane]') || el.closest('[data-clip]')) return;
    const s = useEditor.getState();
    s.select(null);
    s.seek(timeAt(e.clientX));
  };

  return (
    <section aria-label="Timeline" className="glass flex shrink-0 flex-col overflow-hidden rounded-panel" style={{ height }}>
      <ResizeHandle height={height} onResize={setHeight} />
      <Toolbar />

      <div ref={scroller} className="min-h-0 flex-1 overflow-auto overscroll-contain bg-black/25">
        <div className="relative min-h-full" style={{ width: headerWidth + seconds * zoom }}>
          {/* The corner is its own sticky layer so it can sit above the playhead. */}
          <div className="sticky left-0 top-0 z-40 border-b border-r border-line bg-[#131313]" style={{ width: headerWidth, height: sizes.ruler, marginBottom: -sizes.ruler }} />
          <div className="sticky top-0 z-20 border-b border-line bg-[#131313]" style={{ height: sizes.ruler, paddingLeft: headerWidth }}>
            <div onPointerDown={scrub} className="cursor-ew-resize touch-none">
              <Ruler zoom={zoom} seconds={seconds} />
            </div>
          </div>

          <div
            onClick={(e) => {
              // Touch uses click, so swiping the timeline scrolls instead of seeking.
              if ((e.nativeEvent as PointerEvent).pointerType === 'touch') pick(e);
            }}
            onPointerDown={(e) => {
              if (e.pointerType !== 'touch') pick(e);
            }}
          >
            {tracks.map((t) => (
              <Track key={t.id} track={t} height={Math.floor(LANES[t.id] * scale)} timeAt={timeAt} headerWidth={headerWidth} />
            ))}
          </div>

          {snapLine !== null && (
            <div
              aria-hidden
              className="pointer-events-none absolute bottom-0 z-[24] border-l border-dashed border-primary/70"
              style={{ left: headerWidth + snapLine * zoom, top: sizes.ruler }}
            />
          )}
          <Playhead onScrub={scrub} offset={headerWidth} />
        </div>
      </div>
    </section>
  );
}

const maxHeight = () => Math.max(MIN_HEIGHT, window.innerHeight - sizes.topbar - 300);

function ResizeHandle({ height, onResize }: { height: number; onResize: (h: number) => void }) {
  const start = (e: React.PointerEvent) => {
    e.preventDefault();
    const y = e.clientY;
    const onMove = (ev: PointerEvent) => onResize(clamp(height + y - ev.clientY, MIN_HEIGHT, maxHeight()));
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="horizontal"
      aria-label="Resize timeline"
      aria-valuenow={height}
      aria-valuemin={MIN_HEIGHT}
      onPointerDown={start}
      onKeyDown={(e) => {
        const dir = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
        if (!dir) return;
        e.preventDefault();
        onResize(clamp(height + dir * 16, MIN_HEIGHT, maxHeight()));
      }}
      className="group absolute inset-x-0 top-0 z-50 h-2.5 cursor-ns-resize touch-none"
    >
      <span className="absolute left-1/2 top-1 h-[3px] w-9 -translate-x-1/2 rounded-full bg-white/15 transition-colors group-hover:bg-white/50" />
    </div>
  );
}

function Toolbar() {
  const tool = useEditor((s) => s.tool);
  const snapping = useEditor((s) => s.snapping);
  const inspectorOpen = useEditor((s) => s.inspectorOpen);
  const magnetic = useEditor((s) => s.magnetic);
  const selectedId = useEditor((s) => s.selectedId);
  const zoom = useEditor((s) => s.zoom);
  const { set, splitAtPlayhead, removeClip, setZoom, toggleMagnetic } = useEditor.getState();

  // Log scale, so each step of the slider feels the same.
  const toSlider = (z: number) => (Math.log(z / ZOOM.min) / Math.log(ZOOM.max / ZOOM.min)) * 100;
  const fromSlider = (v: number) => ZOOM.min * (ZOOM.max / ZOOM.min) ** (v / 100);

  return (
    <div role="toolbar" aria-label="Timeline tools" className="relative flex shrink-0 items-center gap-0.5 sm:gap-1 border-b border-line overflow-x-auto px-2 pt-1 no-scrollbar md:px-3" style={{ height: TOOLBAR }}>
      <IconButton icon={MousePointer2} label="Select tool" shortcut="V" active={tool === 'select'} onClick={() => set({ tool: 'select' })} />
      <IconButton icon={Scissors} label="Razor tool" shortcut="C" active={tool === 'razor'} onClick={() => set({ tool: 'razor' })} />
      <Divider />
      <IconButton icon={SquareSplitHorizontal} label="Split at playhead" shortcut="S" onClick={splitAtPlayhead} />
      <IconButton icon={Trash2} label="Remove clip" shortcut="Delete" disabled={!selectedId} onClick={() => selectedId && removeClip(selectedId)} />
      <Divider />
      <IconButton icon={Magnet} label="Snapping" active={snapping} onClick={() => set({ snapping: !snapping })} />
      <IconButton icon={FoldHorizontal} label="Magnetic timeline" active={magnetic} onClick={toggleMagnetic} />

      {/* Pinned to the middle so Play sits right under the video. */}
      <div className="absolute left-1/2 hidden -translate-x-1/2 md:block">
        <PlayControls steps />
        <span className="absolute left-full top-1/2 ml-2 -translate-y-1/2">
          <Clock tight />
        </span>
      </div>

      <div className="ml-auto flex items-center gap-1">
        <IconButton icon={ZoomOut} label="Zoom out" shortcut="−" onClick={() => setZoom(zoom / 1.25)} />
        <Range label="Timeline zoom" value={Math.round(toSlider(zoom))} min={0} max={100} step={1} onChange={(v) => setZoom(fromSlider(v))} className="hidden !w-28 sm:block" />
        <IconButton icon={ZoomIn} label="Zoom in" shortcut="+" onClick={() => setZoom(zoom * 1.25)} />
        <IconButton icon={SlidersHorizontal} label="Clip settings" active={inspectorOpen} onClick={() => set({ inspectorOpen: !inspectorOpen })} className="hidden md:grid xl:hidden" />
      </div>
    </div>
  );
}

const Divider = () => <span aria-hidden className="mx-1.5 hidden h-4 w-px bg-line sm:block" />;
