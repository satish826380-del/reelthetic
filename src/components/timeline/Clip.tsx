import { plain } from '../../lib/captions';
import { overlapsHighlight } from '../../lib/motionStyles';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { usePeaks, useThumbs } from '../../lib/mediaInfo';
import { previewUrl } from '../../lib/proxy';
import { sceneStill } from '../../lib/scenes';
import { cx, peak } from '../../lib/utils';
import { useEditor } from '../../store/editor';
import { colors, trackColors } from '../../theme/tokens';
import type { Clip as ClipData } from '../../types';
import { snapMove, snapTime } from './snapping';

type Gesture = 'move' | 'left' | 'right';
const DRAG_THRESHOLD = 3;
let gestures = 0;

interface Props {
  clip: ClipData;
  height: number;
}

export const Clip = memo(function Clip({ clip, height }: Props) {
  const zoom = useEditor((s) => s.zoom);
  const selected = useEditor((s) => s.selectedId === clip.id);
  const razor = useEditor((s) => s.tool === 'razor');
  const locked = useEditor((s) => s.tracks.find((t) => t.id === clip.track)!.locked);
  const [dragging, setDragging] = useState(false);

  const color = trackColors[clip.track];
  const width = Math.max(4, clip.duration * zoom - 1);
  const label = clip.track === 'text' ? plain(clip.text ?? '') || 'Empty caption' : clip.name;

  const suppressClick = useRef(false);
  const drag = useRef<{ pointerId: number; original: ClipData; originX: number; gesture: Gesture; tag: string; moved: boolean } | null>(null);
  const pick = () => {
    const state = useEditor.getState();
    if (clip.track === 'video') {
      const inside = state.playhead >= clip.start && state.playhead < clip.start + clip.duration;
      state.set({ selectedId: clip.id, playing: false, playhead: inside ? state.playhead : clip.start + clip.duration / 2 });
      return;
    }
    if (clip.track !== 'text') return state.select(clip.id);
    // Land inside the caption, past the fade-in. Preserve an intentional scrub within it.
    const at = state.playhead - clip.start;
    const playhead = at >= Math.min(0.18, clip.duration / 2) && at < clip.duration - 0.08
      ? state.playhead : clip.start + clip.duration / 2;
    state.set({ selectedId: clip.id, playing: false, playhead });
  };

  const begin = (e: React.PointerEvent, gesture: Gesture) => {
    if (e.button !== 0 || !e.isPrimary) return;
    e.stopPropagation();
    suppressClick.current = razor;
    const target = (e.currentTarget as HTMLElement).closest<HTMLElement>('[data-clip]')!;
    if (razor) {
      return useEditor.getState().split(clip.id, clip.start + (e.clientX - target.getBoundingClientRect().left) / zoom);
    }
    // Let the browser distinguish a first tap from a swipe.
    if (locked || (e.pointerType === 'touch' && (!selected || (clip.track === 'video' && gesture === 'move')))) return;
    target.setPointerCapture(e.pointerId);
    drag.current = { pointerId: e.pointerId, original: clip, originX: e.clientX, gesture, tag: `gesture:${++gestures}`, moved: false };
  };

  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    const dx = e.clientX - d.originX;
    if (!d.moved && Math.abs(dx) < DRAG_THRESHOLD) return;
    const s = useEditor.getState();
    if (!d.moved) {
      d.moved = true;
      suppressClick.current = true;
      setDragging(true);
      s.set({ playing: false, selectedId: clip.id });
    }
    const dt = dx / s.zoom;
    if (d.gesture === 'move') {
      s.moveClip(clip.id, snapMove(d.original, d.original.start + dt), d.tag);
    } else {
      const edge = d.gesture === 'left' ? d.original.start : d.original.start + d.original.duration;
      s.trimClip(clip.id, d.gesture, snapTime(edge + dt, clip.id), d.tag);
    }
  };

  const finish = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.pointerId) return;
    drag.current = null;
    if (!d.moved) return;
    setDragging(false);
    const s = useEditor.getState();
    s.set({ snapLine: null });
    s.settleClip(clip.id, d.tag, d.gesture === 'move' ? undefined : d.original);
  };

  return (
    <div
      data-clip={clip.id}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={`${label}, ${clip.duration.toFixed(1)} seconds`}
      onPointerDown={(e) => begin(e, 'move')}
      onPointerMove={move}
      onPointerUp={finish}
      onPointerCancel={finish}
      onLostPointerCapture={finish}
      onClick={() => {
        if (razor || suppressClick.current) return;
        pick();
        if (locked) useEditor.getState().notify('Unlock this track to edit its clips');
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          pick();
        }
      }}
      style={{
        left: clip.start * zoom,
        width,
        height,
        // 15% of the track colour over an opaque panel, so overlapping clips stay readable mid-drag.
        background: `linear-gradient(${color}26, ${color}26), ${colors.panel}`,
        borderLeft: `2px solid ${color}`,
      }}
      className={cx(
        'absolute top-0 overflow-hidden rounded-button',
        ((selected && clip.track !== 'video') || razor) && 'touch-none',
        selected && 'z-[2] ring-1 ring-primary',
        dragging ? 'z-[3] cursor-grabbing opacity-90' : 'transition-[left] duration-150',
        !dragging && (razor ? 'cursor-crosshair' : 'cursor-grab'),
        locked && 'opacity-60',
      )}
    >
      {clip.track === 'video' && <Filmstrip clip={clip} width={width} height={height} />}
      {clip.motion?.moments?.some((m) => overlapsHighlight(clip, m)) && <span aria-hidden className="pointer-events-none absolute bottom-1 left-1 rounded bg-black/75 px-1 text-xs text-violet-200">✦</span>}
      {(clip.track === 'audio' || clip.track === 'fx') && <Waveform clip={clip} width={width} height={height} color={color} />}

      <span
        className={cx(
          'pointer-events-none absolute left-2 right-2 truncate text-2xs font-medium text-primary',
          // Short lanes put the name over the picture; tall ones give it a band of its own.
          clip.track === 'video' && height < TALL ? 'hidden' : clip.track === 'text' || (clip.track === 'fx' && height < TALL) ? 'top-1/2 -translate-y-1/2' : 'top-0.5',
          height < TALL && clip.track !== 'text' && '!left-1 !right-auto max-w-[calc(100%-8px)] rounded-[5px] bg-black/65 px-1',
        )}
      >
        {label}
      </span>

      {clip.keyframes
        .filter((k) => k.t >= 0 && k.t <= clip.duration)
        .map((k) => (
          <span
            key={k.t}
            aria-hidden
            title={`Keyframe at ${k.t.toFixed(2)}s`}
            style={{ left: k.t * zoom - 2, borderColor: color }}
            className="pointer-events-none absolute bottom-[5px] size-[7px] -translate-x-1/2 rotate-45 rounded-[1px] border bg-primary"
          />
        ))}

      {selected && !locked && !razor && (
        <>
          <TrimHandle side="left" onPointerDown={(e) => begin(e, 'left')} />
          <TrimHandle side="right" onPointerDown={(e) => begin(e, 'right')} />
        </>
      )}
    </div>
  );
});

function TrimHandle({ side, onPointerDown }: { side: 'left' | 'right'; onPointerDown: (e: React.PointerEvent) => void }) {
  return (
    <span
      aria-hidden
      onPointerDown={onPointerDown}
      className={cx(
        'absolute inset-y-0 z-10 grid w-2 max-w-[30%] touch-none [@media(pointer:coarse)]:w-4 cursor-ew-resize place-items-center bg-primary',
        side === 'left' ? '-left-px rounded-l-[6px]' : 'right-0 rounded-r-[6px]',
      )}
    >
      <span className="h-3 w-px bg-bg" />
    </span>
  );
}

const LABEL_BAND = 18;
const TALL = 50;
const band = (height: number) => (height < TALL ? 0 : LABEL_BAND);

function Filmstrip({ clip, width, height }: { clip: ClipData; width: number; height: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const h = Math.max(8, height - band(height));
  const w = Math.min(4000, Math.ceil(width));
  // Stills come from the preview proxy when there is one: a keyframe every second makes them quick to read.
  const src = clip.motion ? undefined : clip.videoUrl;
  const thumbs = useThumbs(useEditor((s) => (src && s.proxyProgress[src] !== undefined ? undefined : previewUrl(src, s.proxies))));

  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (!c) return;
    if (clip.scene) {
      c.clearRect(0, 0, w, h);
      const fw = Math.round(h * 0.72);
      for (let x = 0; x < w; x += fw) {
        const t = clip.inPoint + (x / w) * clip.duration * clip.speed;
        c.drawImage(sceneStill(clip.scene, Math.round(t * 2) / 2, 60, 84), x, 0, fw - 1, h);
      }
      return;
    }
    if (!thumbs?.thumbs.length) return;
    c.clearRect(0, 0, w, h);
    const first = thumbs.thumbs[0];
    const fw = Math.max(8, Math.round((h * first.width) / first.height));
    for (let x = 0; x < w; x += fw) {
      const t = clip.inPoint + ((x + fw / 2) / Math.max(1, width)) * clip.duration * clip.speed;
      const still = thumbs.thumbs[Math.min(thumbs.thumbs.length - 1, Math.max(0, Math.floor(t / thumbs.every)))];
      c.drawImage(still, x, 0, fw - 1, h);
    }
  }, [clip.scene, clip.inPoint, clip.duration, clip.speed, w, h, width, thumbs]);

  if (clip.poster && !clip.scene && !thumbs?.thumbs.length)
    return (
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 bottom-0 opacity-85"
        style={{ height: h, backgroundImage: `url(${clip.poster})`, backgroundSize: 'auto 100%' }}
      />
    );
  return <canvas ref={canvas} width={w} height={h} aria-hidden className="pointer-events-none absolute bottom-0 left-0 opacity-85" style={{ width: w, height: h }} />;
}

const BAR = 3;

function Waveform({ clip, width, height, color }: { clip: ClipData; width: number; height: number; color: string }) {
  const h = height - band(height) - 4;
  const zoom = useEditor((s) => s.zoom);
  // Real loudness for imported sounds, measured in a worker; built-in sounds keep their drawn shape.
  const real = usePeaks(clip.audioUrl);
  const path = useMemo(() => {
    const mid = h / 2;
    // Bars are tied to source time, so trimming reveals audio instead of sliding it.
    const perSecond = zoom / BAR / clip.speed;
    const first = Math.floor(clip.inPoint * perSecond);
    let d = '';
    const stride = Math.max(1, Math.ceil(width / (BAR * 4096)));
    const level = (i: number) => {
      if (!real) return peak(clip.name, first + i);
      const from = Math.floor(((first + i) / perSecond) * real.perSecond);
      const to = Math.max(from + 1, Math.floor(((first + i + stride) / perSecond) * real.perSecond));
      let v = 0;
      for (let k = from; k < to && k < real.peaks.length; k++) v = Math.max(v, real.peaks[k]);
      return v;
    };
    for (let i = 0; i * BAR < width; i += stride) {
      const half = Math.max(0.5, (level(i) * h) / 2);
      d += `M${i * BAR + 2} ${(mid - half).toFixed(1)}V${(mid + half).toFixed(1)}`;
    }
    return d;
  }, [clip.name, clip.inPoint, clip.speed, width, h, zoom, real]);

  if (h < 6) return null;
  return (
    <svg aria-hidden width={width} height={h} className="pointer-events-none absolute bottom-0.5 left-0">
      <path d={path} stroke={color} strokeWidth={1.5} strokeLinecap="round" opacity={(0.35 + clip.volume * 0.65) * (band(height) ? 1 : 0.7)} />
    </svg>
  );
}
