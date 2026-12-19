import { Maximize, Minimize, ScanLine, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { clamp, cx, timecode } from '../lib/utils';
import { presetOf } from '../lib/captions';
import { useJobs } from '../store/jobs';
import { useDuration, useEditor } from '../store/editor';
import { FRAMES } from './ReelScreen';
import { PreviewCanvas } from './PreviewCanvas';
import { VideoEditor } from './VideoEditor';
import { Clock, PlayControls } from './Transport';
import { IconButton } from './ui/IconButton';
import { Range } from './ui/Slider';

export function PreviewPlayer() {
  const stage = useRef<HTMLElement>(null);
  const aspect = useEditor((s) => s.aspect);
  const auto = useEditor((s) => s.mode === 'auto');
  const phone = useMediaQuery('(max-width: 767px)');
  const [full, setFull] = useState(false);
  const [guides, setGuides] = useState(false);
  const frame = FRAMES[aspect];
  // In Fine-tune, Play lives with the editing tools, so the row under the video goes away.
  const row = auto || full || (phone && aspect !== '9:16');
  // On phones, Play and fullscreen sit in the margins either side of the video.
  const beside = phone && !row;

  useEffect(() => {
    const onChange = () => setFull(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const tools = (
    <>
      {(auto || !phone || full) && <Volume slider={row} />}
      <IconButton icon={ScanLine} label="Show safe area" active={guides} onClick={() => setGuides(!guides)} className="hidden md:grid" />
      <IconButton
        icon={full ? Minimize : Maximize}
        label={full ? 'Exit fullscreen' : 'Fullscreen'}
        onClick={async () => {
          if (document.fullscreenElement) return document.exitFullscreen();
          if (full) return setFull(false);
          if (!document.fullscreenEnabled) return setFull(true);
          try { await stage.current?.requestFullscreen(); } catch { setFull(true); }
        }}
      />
    </>
  );

  return (
    <section ref={stage} aria-label="Preview" className={cx('flex min-w-0 flex-1 flex-col gap-1', full ? 'fixed inset-0 z-50 bg-black p-[max(12px,env(safe-area-inset-bottom))]' : 'relative')}>
      <div className={cx('min-h-0 flex-1', !row && 'md:px-10', beside && aspect === '9:16' && 'px-[50px]')}>
        <div className="flex size-full items-center justify-center [container-type:size]">
          <div
            className="lens relative shrink-0 p-[6px] transition-[width] duration-300"
            style={{ aspectRatio: String(frame.ratio), width: `min(100cqw, ${100 * frame.ratio}cqh)`, borderRadius: frame.radius }}
          >
            <div className="relative size-full overflow-hidden bg-black [container-type:size]" style={{ borderRadius: frame.radius - 6 }}>
              <Live w={frame.w} h={frame.h} />
              {guides && <SafeArea portrait={aspect === '9:16'} />}
            </div>
            {!auto && <VideoEditor w={frame.w} h={frame.h} />}
          </div>
        </div>
      </div>
      {row ? (
        <div className="grid h-10 shrink-0 grid-cols-[auto_auto_1fr_auto] items-center gap-2.5 px-1 md:gap-3">
          <PlayControls />
          <Clock />
          <Scrubber />
          <div className="flex items-center justify-end">{tools}</div>
        </div>
      ) : beside ? (
        <>
          <div className="absolute bottom-0 left-0">{tools}</div>
          <div className="absolute bottom-0 right-0">
            <PlayControls large />
          </div>
          <CaptionHeight />
        </>
      ) : (
        <div className="absolute bottom-0 right-0 flex flex-col md:max-xl:-right-[68px]">{tools}</div>
      )}
    </section>
  );
}

/**
 * Phones: a picked caption's height, on a vertical slider in the margin beside the video.
 * Drag up to raise it. It moves this caption or every caption, as the caption settings say.
 */
function CaptionHeight() {
  const clips = useEditor((s) => s.clips);
  const selected = useEditor((s) => s.selectedId);
  const clip = selected && clips.find((c) => c.id === selected && c.track === 'text');
  const all = useJobs((s) => s.captionScope === 'all');
  const track = useRef<HTMLDivElement>(null);
  if (!clip) return null;
  // From the style's own spot, up to near the top of the frame or down to near the bottom.
  const anchor = presetOf(clip.captionStyle).anchor[1] * 100;
  const top = Math.round(6 - anchor);
  const bottom = Math.round(92 - anchor);
  const y = clamp(Math.round(clip.transform.y), top, bottom);
  const k = (y - top) / Math.max(1, bottom - top);
  const place = (v: number) => useEditor.getState().placeCaptions(clamp(v, top, bottom), all ? undefined : clip.id);
  const follow = (e: React.PointerEvent) => {
    const r = track.current!.getBoundingClientRect();
    place(Math.round(top + clamp((e.clientY - r.top) / r.height, 0, 1) * (bottom - top)));
  };
  return (
    <div
      ref={track}
      role="slider"
      tabIndex={0}
      aria-label={all ? 'Height of every caption' : 'Height of this caption'}
      aria-orientation="vertical"
      aria-valuemin={top}
      aria-valuemax={bottom}
      aria-valuenow={y}
      aria-valuetext={y === 0 ? 'Where the style puts it' : y < 0 ? `${-y}% higher` : `${y}% lower`}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        useEditor.getState().set({ playing: false });
        follow(e);
      }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && follow(e)}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
        if (!d) return;
        e.preventDefault();
        place(y + d);
      }}
      className="absolute right-[13px] top-[12%] z-20 h-[52%] w-6 cursor-ns-resize touch-none outline-none"
    >
      <span className="absolute inset-y-0 left-1/2 w-1 -translate-x-1/2 rounded-full bg-white/20" />
      <span
        className="absolute left-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-black/20 bg-white shadow-[0_2px_8px_rgba(0,0,0,.5)]"
        style={{ top: `${k * 100}%` }}
      />
    </div>
  );
}

/** The editor's preview: a canvas drawn straight from the playback clock (see PreviewCanvas). */
function Live({ w, h }: { w: number; h: number }) {
  const auto = useEditor((s) => s.mode === 'auto');
  const { togglePlay } = useEditor.getState();
  return (
    <>
      <PreviewCanvas w={w} h={h} onPick={auto ? togglePlay : undefined} />
      <ProxyBadge />
    </>
  );
}

/** While a fast preview copy is being made, says so; the original plays meanwhile. */
function ProxyBadge() {
  const progress = Object.values(useEditor((s) => s.proxyProgress));
  if (!progress.length) return null;
  const done = Math.round((progress.reduce((a, b) => a + b, 0) / progress.length) * 100);
  return (
    <span role="status" className="pointer-events-none absolute left-1/2 top-3 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/75 px-2.5 py-1 text-2xs font-medium text-white">
      Optimising preview {done}%
    </span>
  );
}

/** Where a reels app's own buttons and caption cover the frame. */
function SafeArea({ portrait }: { portrait: boolean }) {
  return (
    <div
      aria-hidden
      className={cx(
        'pointer-events-none absolute rounded-md border border-dashed border-white/50',
        portrait ? 'bottom-[20%] left-[6%] right-[16%] top-[12%]' : 'inset-[6%]',
      )}
    />
  );
}

function Volume({ slider }: { slider: boolean }) {
  const volume = useEditor((s) => s.volume);
  const set = useEditor((s) => s.set);
  const last = useRef(volume || 0.8);
  const toggle = () => {
    if (volume > 0) last.current = volume;
    set({ volume: volume > 0 ? 0 : last.current });
  };
  return (
    <>
      <IconButton icon={volume === 0 ? VolumeX : Volume2} label={volume === 0 ? 'Unmute' : 'Mute'} onClick={toggle} />
      {slider && <Range label="Volume" value={Math.round(volume * 100)} min={0} max={100} step={1} onChange={(v) => set({ volume: v / 100 })} className="mr-1 hidden !w-16 lg:block" />}
    </>
  );
}

function Scrubber() {
  const playhead = useEditor((s) => s.playhead);
  const total = useDuration();
  const { seek, set } = useEditor.getState();
  return (
    <Range
      label="Scrub through the reel"
      valueText={timecode(playhead)}
      value={playhead}
      min={0}
      max={total || 1}
      step={1 / 30}
      onChange={(t) => {
        set({ playing: false });
        seek(t);
      }}
    />
  );
}
