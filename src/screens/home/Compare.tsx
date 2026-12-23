/**
 * "Before and after": raw clips next to their finished edits, playing in step. The raw clips are in
 * public/styles/raw/<style id>.mp4 (no sound); the edits are the style examples in public/styles.
 */
import { useReducedMotion } from 'framer-motion';
import { Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { STYLE_CARDS, type StyleCard } from '../../data/styles';
import { RevealText } from './Reveal';

/** The styles with a raw clip to compare against. */
const PAIRS = ['r7-poster-behind-head', 'r6-chest-neon-cards'].flatMap((id) => STYLE_CARDS.filter((s) => s.id === id));

export function Compare() {
  /** The one edit playing with sound. */
  const [sound, setSound] = useState<string | null>(null);
  return (
    <section id="compare" aria-labelledby="compare-title" className="mx-auto max-w-[1440px] scroll-mt-20 px-4 pt-16 md:px-6 md:pt-32">
      <div className="grid gap-4 lg:grid-cols-2 lg:items-end lg:gap-6">
        <h2 id="compare-title" className="hero-title text-[clamp(34px,4.4vw,64px)] leading-[1.02]">
          <RevealText inView text="Same clip. Before and after." />
        </h2>
        <p className="max-w-[46ch] text-[15.5px] text-white/60 lg:justify-self-end">
          On the left, the clip as it was filmed. On the right, the same clip as a finished reel. Turn the sound on to hear the edit.
        </p>
      </div>
      <ul className="mt-8 grid grid-cols-1 gap-2 md:mt-12 lg:grid-cols-2">
        {PAIRS.map((s) => (
          <Pair key={s.id} style={s} loud={sound === s.id} onSound={(on) => setSound(on ? s.id : null)} />
        ))}
      </ul>
    </section>
  );
}

const FRAME = 'relative aspect-[9/16] overflow-hidden rounded-[16px] bg-black sm:rounded-[20px]';
const TAG = 'absolute left-2 top-2 rounded-full px-2.5 py-1 text-[12px] font-medium backdrop-blur-md sm:left-3 sm:top-3';
const ROUND = 'grid size-11 shrink-0 place-items-center rounded-full bg-white/[.08] text-white transition-[background-color,transform] hover:bg-white/[.14] active:scale-90';

/** One raw clip and its edit. The edit leads; the raw clip follows its position. */
function Pair({ style, loud, onSound }: { style: StyleCard; loud: boolean; onSound: (on: boolean) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const raw = useRef<HTMLVideoElement>(null);
  const edit = useRef<HTMLVideoElement>(null);
  /** The visitor pressed pause, so scrolling back doesn't start it again. */
  const held = useRef(false);
  const still = useReducedMotion();
  const [playing, setPlaying] = useState(false);

  const start = () => void edit.current?.play().catch(() => {});

  // Both download and play only while they are on screen.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) edit.current?.pause();
      else if (!held.current && !still) start();
    }, { threshold: 0.25 });
    io.observe(el);
    return () => io.disconnect();
  }, [still]);

  // Unmuting starts from a click, so browsers allow the sound.
  useEffect(() => {
    const v = edit.current;
    if (!v) return;
    v.muted = !loud;
    if (loud) {
      held.current = false;
      start();
    }
  }, [loud]);

  /** Keeps the raw clip in step: a jump when it is far off (or the edit looped), a slight speed change when close. */
  const follow = () => {
    const a = edit.current;
    const b = raw.current;
    if (!a || !b || a.paused) return;
    if (b.readyState >= 1 && !b.seeking) {
      const behind = a.currentTime - b.currentTime;
      if (Math.abs(behind) > 0.6) b.currentTime = Math.min(a.currentTime, b.duration || a.currentTime);
      b.playbackRate = Math.abs(behind) > 0.6 || Math.abs(behind) < 0.03 ? 1 : 1 + behind;
    }
    if (b.paused && !b.ended) void b.play().catch(() => {});
  };

  const toggle = () => {
    const v = edit.current;
    if (!v) return;
    held.current = !v.paused;
    if (v.paused) start();
    else v.pause();
  };

  return (
    <li className="card-lift rounded-[24px] p-2.5 sm:rounded-[28px] sm:p-4">
      <div ref={box} className="grid grid-cols-2 gap-2 sm:gap-3">
        <div className={FRAME}>
          <video ref={raw} src={`/styles/raw/${style.id}.mp4`} poster={`/styles/raw/${style.id}.jpg`} muted playsInline preload="none" aria-label={`${style.name}: the raw clip`} className="size-full object-cover" />
          <span className={`${TAG} bg-black/55 text-white/85`}>Raw</span>
        </div>
        <div className={FRAME}>
          <video
            ref={edit}
            src={style.video!}
            poster={style.poster ?? undefined}
            muted
            loop
            playsInline
            preload="none"
            onPlay={() => setPlaying(true)}
            onPlaying={follow}
            onTimeUpdate={follow}
            onWaiting={() => raw.current?.pause()}
            onPause={() => {
              setPlaying(false);
              raw.current?.pause();
            }}
            aria-label={`${style.name}: the finished edit`}
            className="size-full object-cover"
          />
          <span className={`${TAG} bg-white text-black`}>Edited</span>
        </div>
      </div>
      <div className="flex items-center gap-2 px-1.5 pb-1 pt-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-[16px] font-medium">{style.name}</h3>
          <p className="truncate text-[13px] text-white/50">{style.tag}</p>
        </div>
        <button type="button" onClick={toggle} aria-label={playing ? `Pause ${style.name}` : `Play ${style.name}`} className={ROUND}>
          {playing ? <Pause size={17} aria-hidden /> : <Play size={17} aria-hidden />}
        </button>
        <button type="button" onClick={() => onSound(!loud)} aria-pressed={loud} aria-label={loud ? `Mute ${style.name}` : `Unmute ${style.name}`} className={ROUND}>
          {loud ? <Volume2 size={17} aria-hidden /> : <VolumeX size={17} aria-hidden />}
        </button>
      </div>
    </li>
  );
}
