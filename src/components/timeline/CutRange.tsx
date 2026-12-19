import { ChevronLeft, ChevronRight, Scissors } from 'lucide-react';
import { memo, useEffect, useRef, useState } from 'react';
import { end } from '../../lib/clips';
import { clamp, FPS, timecode } from '../../lib/utils';
import { useEditor } from '../../store/editor';

type Edge = 'start' | 'end';
type Drag = { id: number; edge?: Edge; origin: number; offset: number };

/** The overview spans the entire video, independent of the scrub timeline's zoom. */
export function CutRange({ onClose }: { onClose: () => void }) {
  const clips = useEditor((s) => s.clips);
  const total = clips.reduce((t, c) => c.track === 'video' ? Math.max(t, end(c)) : t, 0);
  const original = useRef(useEditor.getState().playhead);
  const last = Math.ceil(total * FPS);
  const [range, setRange] = useState(() => {
    const size = Math.max(1, Math.min(2 * FPS, Math.round(last / 5)));
    const start = clamp(Math.round(original.current * FPS), 0, last - size);
    return { start, end: start + size };
  });
  const drag = useRef<Drag | null>(null);
  const seconds = (frame: number) => Math.min(total, frame / FPS);
  const { set, cutRange } = useEditor.getState();
  const cancel = () => {
    set({ playing: false });
    useEditor.getState().seek(original.current);
    onClose();
  };
  useEffect(() => {
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') cancel(); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onClose]);

  const change = (edge: Edge, value: number, anchor = range[edge === 'start' ? 'end' : 'start']) => {
    const next = edge === 'start'
      ? { start: clamp(value, 0, anchor - 1), end: anchor }
      : { start: anchor, end: clamp(value, anchor + 1, last) };
    setRange(next);
    set({ playing: false, playhead: seconds(next[edge]) });
  };
  const frame = (e: React.PointerEvent) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.round((e.clientX - rect.left) / rect.width * last);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d?.id !== e.pointerId) return;
    const at = frame(e) - d.offset;
    if (d.edge) change(d.edge, at);
    else if (at !== d.origin) change(at < d.origin ? 'start' : 'end', at, d.origin);
  };
  const from = seconds(range.start);
  const to = seconds(range.end);
  return (
    <section aria-label="Cut range" className="shrink-0 space-y-2 rounded-[22px] border border-line bg-panel p-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <strong>Cut range</strong>
        <span className="text-secondary">Drag across the strip or pull either edge</span>
      </div>
      <div className="relative mx-6 h-14 touch-none select-none rounded-lg bg-white/10"
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          const edge = (e.target as HTMLElement).closest<HTMLElement>('[data-edge]')?.dataset.edge as Edge | undefined;
          const at = frame(e);
          drag.current = { id: e.pointerId, edge, origin: clamp(at, 0, last), offset: edge ? at - range[edge] : 0 };
          e.currentTarget.setPointerCapture(e.pointerId);
          set({ playing: false });
        }}
        onPointerMove={move}
        onPointerUp={(e) => { if (e.isPrimary) { move(e); drag.current = null; } }}
        onLostPointerCapture={() => { drag.current = null; }}
      >
        <Overview total={total} />
        <div className="absolute inset-y-0 border-y-2 border-rose-400 bg-rose-500/40" style={{ left: range.start / last * 100 + '%', right: (1 - range.end / last) * 100 + '%' }}>
          {(['start', 'end'] as const).map((edge) => (
            <div key={edge} role="slider" tabIndex={0} aria-label={'Cut ' + edge} data-edge={edge}
              aria-valuenow={range[edge]} aria-valuetext={timecode(seconds(range[edge]))}
              aria-valuemin={edge === 'start' ? 0 : range.start + 1}
              aria-valuemax={edge === 'start' ? range.end - 1 : last}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
                e.preventDefault();
                change(edge, range[edge] + (e.key === 'ArrowLeft' ? -1 : 1));
              }}
              className={'absolute -inset-y-0.5 grid w-6 cursor-ew-resize place-items-center bg-rose-400 after:absolute after:-inset-y-2 ' + (edge === 'start' ? 'right-full rounded-l-lg after:-left-3 after:right-0' : 'left-full rounded-r-lg after:-right-3 after:left-0')}>
              <span className="h-5 w-1 rounded-full bg-black/70" />
            </div>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {(['start', 'end'] as const).map((edge) => (
          <div key={edge} className="flex items-center justify-between rounded-xl bg-white/5">
            <button type="button" className="grid h-11 flex-1 place-items-center" aria-label={'Move ' + edge + ' back one frame'} onClick={() => change(edge, range[edge] - 1)}><ChevronLeft size={17} /></button>
            <button type="button" className="tnum h-11" onClick={() => change(edge, range[edge])}>
              <span className="block capitalize text-secondary">{edge}</span>{timecode(seconds(range[edge]))}
            </button>
            <button type="button" className="grid h-11 flex-1 place-items-center" aria-label={'Move ' + edge + ' forward one frame'} onClick={() => change(edge, range[edge] + 1)}><ChevronRight size={17} /></button>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2 font-semibold">
        <button type="button" className="h-11 flex-1 rounded-full border border-line" onClick={cancel}>Cancel</button>
        <button type="button" className="flex h-11 flex-[2] items-center justify-center gap-2 rounded-full bg-rose-400 text-black"
          onClick={() => { if (cutRange(from, to)) onClose(); }}>
          <Scissors size={16} /> Remove {(to - from).toFixed(2)}s
        </button>
      </div>
      <p className="text-center text-secondary">Cuts video, captions and audio on unlocked tracks.</p>
    </section>
  );
}

const Overview = memo(function Overview({ total }: { total: number }) {
  const clips = useEditor((s) => s.clips);
  return <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
    {clips.map((c) => (c.track === 'video' || c.track === 'text') && (
      <span key={c.id} className={c.track === 'video' ? 'absolute top-0 bottom-3 border-r border-black/40 bg-sky-900' : 'absolute bottom-0 h-2 rounded-sm border-r border-black bg-violet-400'}
        style={{ left: c.start / total * 100 + '%', width: c.duration / total * 100 + '%', backgroundImage: c.poster ? 'url(' + c.poster + ')' : undefined, backgroundSize: 'auto 100%' }} />
    ))}
  </div>;
});
