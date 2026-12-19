import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { useLoopTime } from '../hooks/useLoopTime';
import { loadCaptionFonts, drawCaption, drawSample, tokens } from '../lib/captions';
import { drawPerson, matteBroken, personMask } from '../lib/matte';
import { identity } from '../lib/clips';
import { drawShot } from '../lib/shotFrame';
import type { CaptionStyle, Clip } from '../types';

/** True once the caption fonts can be drawn to canvas. */
function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    void loadCaptionFonts().then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);
  return ready;
}

interface Footage {
  clip: Clip;
  /** Seconds into the clip. */
  local: number;
  /** The element showing it, to copy the picture from. */
  find: () => Element | null;
}

/**
 * Every caption on screen at `now`, over a w × h frame. Given the footage, it redraws
 * the shot itself so hero words can go between the background and the person.
 */
export function CaptionLayer({ clips, now, w, h, playing = false, footage }: { clips: Clip[]; now: number; w: number; h: number; playing?: boolean; footage?: Footage }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLCanvasElement | null>(null);
  const words = useRef<HTMLCanvasElement | null>(null);
  /** The person, found in the last frame looked at, and the video file it came from. */
  const mask = useRef<{ source: string; canvas: HTMLCanvasElement } | null>(null);
  const busy = useRef(false);
  /** The frame last sent to find the person, so a redraw doesn't ask again. */
  const asked = useRef('');
  const [, redraw] = useState(0);
  const ready = useFontsReady();
  const [applying, setApplying] = useState(false);
  const previous = useRef<Clip[]>([]);
  const outgoing = useRef<HTMLCanvasElement>(null);
  // Show feedback for edits to the visible caption, never for playback or scrubbing.
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = clips;
    if (playing) return;
    const changed = clips.find((clip) => before.some((old) => old.id === clip.id &&
      (old.text !== clip.text || old.captionStyle !== clip.captionStyle || old.color !== clip.color || old.layer !== clip.layer)));
    if (!changed) return;
    const old = before.find((c) => c.id === changed.id);
    const copy = outgoing.current;
    const current = ref.current;
    if (old?.text === changed.text && copy && current && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      copy.width = current.width;
      copy.height = current.height;
      copy.getContext('2d')?.drawImage(current, 0, 0);
      copy.getAnimations().forEach((a) => a.cancel());
      copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 240, easing: 'ease-out' });
    }
    setApplying(true);
  }, [clips, playing]);

  const caption = clips[0];
  useEffect(() => {
    if (!applying) return;
    if (playing) return setApplying(false);
    const started = performance.now();
    let timer = window.setTimeout(check, 280);
    function check() {
      if ((!ready || busy.current) && performance.now() - started < 2500) {
        timer = window.setTimeout(check, 80);
      } else setApplying(false);
    }
    return () => clearTimeout(timer);
  }, [applying, playing, ready, caption]);
  useLayoutEffect(() => {
    const el = ref.current!;
    const W = el.width;
    const H = el.height;
    const c = el.getContext('2d')!;
    const all = () => {
      c.clearRect(0, 0, W, H);
      clips.forEach((clip) => drawCaption(c, clip, now - clip.start, W, H));
    };
    const source = footage ? footage.find() : null;
    const image = source instanceof HTMLVideoElement || source instanceof HTMLCanvasElement ? source : null;
    if (!footage || !image || matteBroken()) return all();
    // Keep every word visible until the frame and person mask are available.
    if (image instanceof HTMLVideoElement && (image.seeking || image.readyState < 2)) {
      all();
      const again = () => redraw((n) => n + 1);
      const events = ['seeked', 'loadeddata'] as const;
      events.forEach((e) => image.addEventListener(e, again, { once: true }));
      return () => events.forEach((e) => image.removeEventListener(e, again));
    }
    c.clearRect(0, 0, W, H);

    // The shot as it looks on screen, drawn the same way the exporter does.
    frame.current ??= document.createElement('canvas');
    const f = frame.current;
    if (f.width !== W || f.height !== H) {
      f.width = W;
      f.height = H;
    }
    drawShot(f.getContext('2d')!, image, footage.clip, footage.local, W, H);

    // Shots cut from one file share its cutout: keyed by shot, every cut would lose the person for
    // a frame or two, and the words behind them would flash in front.
    const from = footage.clip.videoUrl ?? footage.clip.scene ?? footage.clip.id;
    const m = mask.current?.source === from ? mask.current.canvas : null;
    if (m) {
      // The words behind the person go on a layer of their own first, to know if there are any.
      words.current ??= document.createElement('canvas');
      const wl = words.current;
      if (wl.width !== W || wl.height !== H) {
        wl.width = W;
        wl.height = H;
      }
      const wc = wl.getContext('2d')!;
      wc.clearRect(0, 0, W, H);
      const behind = clips.reduce((n, clip) => n + drawCaption(wc, clip, now - clip.start, W, H, 'behind'), 0);
      if (behind) {
        // The whole picture is drawn here from one frame: background, words, then the person. Copying only
        // the person over the playing video would leave them a frame behind it, and the shot would shake.
        c.drawImage(f, 0, 0);
        c.drawImage(wl, 0, 0);
        drawPerson(c, f, m, W, H);
      }
      clips.forEach((clip) => drawCaption(c, clip, now - clip.start, W, H, 'front'));
    } else all();

    // Find the person once per new frame, one at a time, so the cutout keeps up with them.
    const key = `${footage.clip.id}:${Math.floor(footage.local * (playing ? 15 : 30))}:${W}`;
    if (busy.current || asked.current === key) return;
    busy.current = true;
    asked.current = key;
    void personMask(f, W, H)
      .then((next) => {
        // No model after all: draw again, with every word in front.
        if (!next) {
          mask.current = null;
          return void redraw((n) => n + 1);
        }
        const fresh = mask.current?.source !== from;
        mask.current = { source: from, canvas: next };
        if (!playing || fresh || ref.current?.dataset.paused === 'true') redraw((n) => n + 1);
      })
      .finally(() => {
        busy.current = false;
      });
  });
  return (
    <>
      <canvas
        ref={ref} width={w * 2} height={h * 2} data-paused={!playing} aria-hidden
        className="pointer-events-none absolute inset-0 size-full transition-opacity duration-200 motion-reduce:transition-none"
        style={{ opacity: applying ? 0.72 : 1 }}
      />
      <canvas ref={outgoing} aria-hidden className="pointer-events-none absolute inset-0 size-full opacity-0" />
      {applying && (
        <span role="status" className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-black/80 px-3 py-1.5 text-2xs font-medium text-white">
          <LoaderCircle size={13} aria-hidden className="motion-safe:animate-spin" /> Applying caption
        </span>
      )}
    </>
  );
}

/** A caption style shown as a sample; `playing` runs its animation. */
export function CaptionSample({ text, style, color, playing = false }: { text: string; style: CaptionStyle; color?: string; playing?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const ready = useFontsReady();
  const all = tokens(text);
  const length = all.length * 0.42 + 0.6;
  const t = useLoopTime(playing, -1);
  const W = 320;
  const H = 180;
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.clearRect(0, 0, W, H);
    const step = (length - 0.6) / all.length;
    const clip: Clip = {
      id: '', track: 'text', name: '', text, captionStyle: style, color, start: 0, duration: length, inPoint: 0, transform: identity,
      words: all.map((w, i) => ({ text: w, start: i * step, end: (i + 1) * step })),
      keyframes: [], speed: 1, volume: 1,
    };
    // At rest, show the moment the whole caption is up.
    drawSample(c, clip, t < 0 ? (style === 'oneword' ? step * 2 + 0.2 : length - 0.45) : t % length, W, H);
  }, [text, style, color, t, ready]);
  return <canvas ref={ref} width={W} height={H} aria-hidden className="block aspect-[16/9] w-full" />;
}
