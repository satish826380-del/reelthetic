import { Pencil, RotateCw, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { measureCaption, plain, presetOf, retext } from '../lib/captions';
import { transformAt } from '../lib/clips';
import { clamp, cx, uid } from '../lib/utils';
import { useEditor } from '../store/editor';
import { useJobs } from '../store/jobs';
import type { Clip, Transform } from '../types';
import { onScreen } from './ReelScreen';

interface Point {
  x: number;
  y: number;
}

interface Gesture {
  all: boolean;
  pending?: Partial<Transform>;
  id: string;
  kind: 'move' | 'size';
  tag: string;
  base: Transform;
  from: Map<number, Point>;
  now: Map<number, Point>;
  moved: boolean;
  /** Where the layer sits with no offset, as a fraction of the frame. */
  pivot: [number, number];
}

/** Percent of the frame within which things stick to the middle. */
const STICKY = 1.6;
const HANDLE =
  'pointer-events-auto absolute grid size-7 touch-none place-items-center rounded-full bg-white text-black shadow-[0_2px_8px_rgba(0,0,0,.5)] after:absolute after:-inset-2';

const centre = (points: Point[]) => ({ x: points.reduce((n, p) => n + p.x, 0) / points.length, y: points.reduce((n, p) => n + p.y, 0) / points.length });
const span = (a: Point, b: Point) => ({ length: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI });

/** Lays over the preview so captions and footage can be dragged, pinched, resized and retyped in place. */
export function VideoEditor({ w, h }: { w: number; h: number }) {
  const clips = useEditor((s) => s.clips);
  const tracks = useEditor((s) => s.tracks);
  const playhead = useEditor((s) => s.playhead);
  const playing = useEditor((s) => s.playing);
  const selectedId = useEditor((s) => s.selectedId);
  const { select, set, setTransform, removeClip } = useEditor.getState();
  const frame = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const lastTap = useRef({ id: '', at: 0 });
  const [editing, setEditing] = useState<string | null>(null);
  const [guide, setGuide] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });

  const { now, video, captions } = onScreen(clips, tracks, playhead, w, h);
  const selected = playing ? undefined : [video, ...captions].find((c) => c && c.id === selectedId);
  const isLocked = (c: Clip) => !!tracks.find((t) => t.id === c.track)?.locked;
  const at = (c: Clip) => transformAt(c, now - c.start);
  const pivot = (c: Clip): [number, number] => (c.track === 'text' ? presetOf(c.captionStyle).anchor : [0.5, 0.5]);

  const edit = (id: string) => {
    set({ playing: false });
    select(id);
    setEditing(id);
  };

  const begin = (kind: Gesture['kind'], c: Clip) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    const point = { x: e.clientX, y: e.clientY };
    const g = gesture.current;
    if (g && g.kind === 'move' && g.id === selectedId && g.from.size === 1) {
      // A second finger joins: start again from here, as a pinch.
      g.now.set(e.pointerId, point);
      g.from = new Map(g.now);
      const held = clips.find((k) => k.id === g.id);
      if (held) g.base = at(held);
      g.moved = true;
      frame.current!.setPointerCapture(e.pointerId);
      return;
    }
    const wasSelected = c.id === selectedId;
    if (c.track === 'text') set({ playing: false });
    if (!wasSelected) select(c.id);
    // Footage has to be selected first, so a stray swipe can't shift the shot.
    if (isLocked(c) || (c.track === 'video' && !wasSelected)) return;
    if (editing && editing !== c.id) setEditing(null);
    gesture.current = {
      all: c.track === 'text' && useJobs.getState().captionScope === 'all',
      id: c.id, kind, tag: `gesture:${uid()}`, base: at(c), pivot: pivot(c), from: new Map([[e.pointerId, point]]), now: new Map([[e.pointerId, point]]), moved: false,
    };
    frame.current!.setPointerCapture(e.pointerId);
  };

  const move = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g?.now.has(e.pointerId)) return;
    g.now.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const from = [...g.from.values()];
    const to = [...g.now.values()];
    const a = centre(from);
    const b = centre(to);
    if (!g.moved && Math.hypot(b.x - a.x, b.y - a.y) < 4) return;
    if (!g.moved && useEditor.getState().playing) set({ playing: false });
    g.moved = true;
    const r = frame.current!.getBoundingClientRect();
    const next: Partial<Transform> = {};

    if (g.kind === 'move') {
      let x = clamp(g.base.x + ((b.x - a.x) / r.width) * 100, -100, 100);
      let y = clamp(g.base.y + ((b.y - a.y) / r.height) * 100, -100, 100);
      if (Math.abs(x) < STICKY) x = 0;
      if (Math.abs(y) < STICKY) y = 0;
      const gx = x === 0 ? g.pivot[0] * 100 : null;
      const gy = y === 0 ? g.pivot[1] * 100 : null;
      setGuide((was) => (was.x === gx && was.y === gy ? was : { x: gx, y: gy }));
      next.x = x;
      next.y = y;
    }
    let grip: [Point, Point, Point, Point] | null = null;
    if (g.kind === 'size') {
      const c = { x: r.left + r.width * (g.pivot[0] + g.base.x / 100), y: r.top + r.height * (g.pivot[1] + g.base.y / 100) };
      grip = [c, from[0], c, to[0]];
    } else if (to.length === 2) grip = [from[0], from[1], to[0], to[1]];
    if (grip) {
      const s = span(grip[0], grip[1]);
      const t = span(grip[2], grip[3]);
      next.scale = clamp((g.base.scale * t.length) / s.length, 0.1, 3);
      let turn = ((((g.base.rotation + t.angle - s.angle + 180) % 360) + 360) % 360) - 180;
      const square = Math.round(turn / 90) * 90;
      if (Math.abs(turn - square) < 4) turn = square;
      next.rotation = Math.round(turn);
    }
    // Preview one line under the finger. Commit the rest once on release, in the same undo step.
    if (g.all) g.pending = { ...g.pending, ...next };
    setTransform(g.id, next, g.tag);
  };

  const finish = (e: React.PointerEvent) => {
    const g = gesture.current;
    if (!g?.now.delete(e.pointerId)) return;
    if (g.now.size) {
      // One finger of a pinch lifted: carry on as a drag.
      g.from = new Map(g.now);
      const c = useEditor.getState().clips.find((k) => k.id === g.id);
      if (c) g.base = at(c);
      return;
    }
    gesture.current = null;
    if (g.pending) useEditor.getState().transformCaptions(g.pending, g.tag);
    setGuide({ x: null, y: null });
    if (g.moved || g.kind !== 'move' || e.type !== 'pointerup') return;
    const t = performance.now();
    const twice = lastTap.current.id === g.id && t - lastTap.current.at < 380;
    lastTap.current = { id: g.id, at: t };
    if (twice && clips.find((c) => c.id === g.id)?.track === 'text') edit(g.id);
  };

  const box = (c: Clip): React.CSSProperties => {
    const t = at(c);
    const m = measureCaption(c, now - c.start, w, h);
    const cqw = (px: number) => `${((px * t.scale) / w) * 100}cqw`;
    const cqh = (px: number) => `${((px * t.scale) / h) * 100}cqh`;
    // The box hangs off the caption's anchor, and turns about it.
    return {
      left: `${m.ax * 100 + t.x}%`,
      top: `${m.ay * 100 + t.y}%`,
      width: cqw(m.x1 - m.x0),
      height: cqh(m.y1 - m.y0),
      transformOrigin: '0 0',
      transform: `rotate(${t.rotation}deg) translate(${cqw(m.x0)}, ${cqh(m.y0)})`,
    };
  };

  const editingClip = selected?.track === 'text' && selected.id === editing ? selected : null;
  const adjustable = selected && !isLocked(selected) && !editingClip ? selected : null;

  return (
    <div ref={frame} className="absolute inset-[6px] touch-none select-none [container-type:size]" onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      {video && <div className="absolute inset-0" onPointerDown={begin('move', video)} />}
      {captions.map((c) => (
        <div
          key={c.id}
          role="button"
          tabIndex={0}
          aria-label={`Caption: ${plain(c.text ?? '')}. Press Enter to edit the words.`}
          onKeyDown={(e) => e.key === 'Enter' && edit(c.id)}
          onFocus={(e) => e.currentTarget.matches(':focus-visible') && select(c.id)}
          onPointerDown={begin('move', c)}
          className={cx('absolute rounded-md', c.id === selectedId ? 'cursor-move' : 'cursor-pointer hover:ring-1 hover:ring-white/50')}
          style={box(c)}
        />
      ))}

      {guide.x !== null && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-px bg-white/70" style={{ left: `${guide.x}%` }} />}
      {guide.y !== null && <span aria-hidden className="pointer-events-none absolute inset-x-0 h-px bg-white/70" style={{ top: `${guide.y}%` }} />}

      {adjustable && (
        <div
          className={cx('pointer-events-none absolute rounded-md', adjustable.track === 'text' ? 'border border-dashed border-white' : 'border border-white/70')}
          style={adjustable.track === 'text' ? box(adjustable) : { inset: 10, borderRadius: 18 }}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="Drag to resize and rotate"
            title="Drag to resize and rotate"
            onPointerDown={begin('size', adjustable)}
            className={cx(HANDLE, 'cursor-nwse-resize', adjustable.track === 'text' ? 'top-[calc(100%+9px)] -right-3.5' : 'bottom-2 right-2')}
          >
            <RotateCw size={14} strokeWidth={2.2} aria-hidden />
          </button>
        </div>
      )}

      {/* Keep actions clear of the resize grip even on a tiny one-word caption. */}
      {adjustable?.track === 'text' && (
        <div
          role="group"
          aria-label="Caption actions"
          className={cx(
            'absolute left-1/2 flex -translate-x-1/2 items-center divide-x divide-white/20 rounded-full bg-black/80 text-white shadow-md',
            pivot(adjustable)[1] + at(adjustable).y / 100 < 0.4 ? 'bottom-3' : 'top-3',
          )}
        >
          <button type="button" aria-label="Edit the words" onClick={() => edit(adjustable.id)} className="flex h-11 items-center gap-1.5 whitespace-nowrap rounded-l-full px-3 text-ui font-medium hover:bg-white/15">
            <Pencil size={14} aria-hidden /> Edit
          </button>
          <button type="button" aria-label="Delete caption" onClick={() => removeClip(adjustable.id)} className="grid size-11 place-items-center rounded-r-full hover:bg-white/15">
            <Trash2 size={15} aria-hidden />
          </button>
        </div>
      )}
      {editingClip && <Words key={editingClip.id} clip={editingClip} y={presetOf(editingClip.captionStyle).anchor[1] * 100 + at(editingClip).y} onDone={() => setEditing(null)} />}
    </div>
  );
}

function Words({ clip, y, onDone }: { clip: Clip; y: number; onDone: () => void }) {
  const updateClip = useEditor((s) => s.updateClip);
  const field = useRef<HTMLTextAreaElement>(null);
  const [tag] = useState(() => `gesture:${uid()}`);
  useEffect(() => {
    field.current?.focus({ preventScroll: true });
    field.current?.select();
  }, []);
  return (
    <textarea
      ref={field}
      aria-label="Caption words"
      rows={2}
      value={clip.text}
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => updateClip(clip.id, { text: e.target.value, words: retext(clip.words, e.target.value) }, tag)}
      onBlur={onDone}
      onKeyDown={(e) => {
        if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
          e.preventDefault();
          onDone();
        }
      }}
      className="glass-strong !absolute left-1/2 w-[90%] -translate-x-1/2 -translate-y-1/2 select-text resize-none rounded-[18px] px-4 py-3 text-center text-[16px] font-medium leading-snug text-white outline-none"
      style={{ top: `${clamp(y, 12, 88)}%` }}
    />
  );
}
