import { plain } from '../lib/captions';
import { motion, useReducedMotion } from 'framer-motion';
import { Check, Link2, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Footage } from '../components/Footage';
import { ReelScreen } from '../components/ReelScreen';
import { ReferenceLoop } from '../components/ReferenceLoop';
import { clips as sampleClips, media, references, tracks } from '../data/mock';
import { totalDuration } from '../lib/clips';
import { clamp, cx } from '../lib/utils';
import { trackColors } from '../theme/tokens';
import type { CaptionStyle } from '../types';
import { RevealText } from './home/Reveal';

interface DemoProps {
  /** Seconds into this step. */
  t: number;
  active: boolean;
}

const STEPS = [
  { title: 'Choose a reel you love', body: 'Paste its link. We read its pace, captions and transitions.', tone: 'card-lift text-primary', soft: 'text-white/60', demo: MatchDemo },
  { title: 'Drop in your clips', body: 'Everything you shot, in any order. We pick the good parts.', tone: 'bg-[linear-gradient(180deg,#0E1830,#0A0F1C)] text-primary shadow-rim', soft: 'text-white/60', demo: ClipsDemo },
  { title: 'Get the finished cut', body: 'Trimmed, captioned and set to music in one press.', tone: 'bg-[#161618] text-primary shadow-rim', soft: 'text-white/60', demo: CutDemo },
  { title: 'Say what to change', body: 'Ask in plain words, or open the timeline and do it yourself.', tone: 'bg-[linear-gradient(180deg,#00335B_0%,#0A9DFF_100%)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.4)]', soft: 'text-white/75', demo: AskDemo },
];

/** Seconds each card stays in front. */
const LENGTH = 5.5;
/** The moment shown when motion is off. */
const STILL = 4.6;
const SPRING = { type: 'spring', stiffness: 130, damping: 22 } as const;
const total = totalDuration(sampleClips);
const N = STEPS.length;

/** Four large cards that glide past on their own. Swipe, tap a neighbour, or use the bars. */
export function HowItWorks() {
  const reduced = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [{ step, t }, setClock] = useState({ step: 0, t: 0 });
  const running = visible && !paused && !reduced;
  const show = (i: number) => setClock({ step: (i + N) % N, t: 0 });

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.3 });
    if (root.current) io.observe(root.current);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      // Capped, so returning to a sleeping tab doesn't skip ahead.
      const dt = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      setClock((c) => (c.t + dt < LENGTH ? { ...c, t: c.t + dt } : { step: (c.step + 1) % N, t: 0 }));
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [running]);

  return (
    <div ref={root} className="flex min-h-[100dvh] flex-col justify-center gap-6 overflow-hidden pb-10 pt-24 md:gap-8">
      <h2 className="serif-title px-5 text-center text-[clamp(34px,3.6vw,48px)] leading-[1.05]">
        <RevealText inView text="How it works" />
      </h2>

      <motion.div
        onPanEnd={(_, info) => Math.abs(info.offset.x) > 50 && show(step + (info.offset.x < 0 ? 1 : -1))}
        className="relative h-[clamp(440px,62vh,620px)] touch-pan-y select-none"
      >
        {STEPS.map((s, i) => {
          let offset = (i - step + N) % N;
          if (offset === N - 1) offset = -1;
          return <Card key={s.title} {...s} offset={offset} t={reduced ? STILL : t} onShow={() => show(i)} />;
        })}
      </motion.div>

      <div className="mx-auto flex w-full max-w-[420px] items-center gap-4 px-5">
        <ol className="flex flex-1 gap-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex-1">
              <button type="button" aria-current={i === step ? 'step' : undefined} aria-label={s.title} onClick={() => show(i)} className="w-full rounded-lg py-4">
                <span className="block h-1 overflow-hidden rounded-full bg-white/15">
                  <span className="block h-full origin-left bg-white" style={{ transform: `scaleX(${i < step ? 1 : i > step ? 0 : reduced ? 1 : t / LENGTH})` }} />
                </span>
              </button>
            </li>
          ))}
        </ol>
        {!reduced && (
          <button type="button" aria-label={paused ? 'Play walkthrough' : 'Pause walkthrough'} onClick={() => setPaused(!paused)} className="grid size-10 shrink-0 place-items-center rounded-full border border-white/15 text-primary transition-[background-color,transform] hover:bg-white/[.08] active:scale-95">
            {paused ? <Play size={15} aria-hidden /> : <Pause size={15} aria-hidden />}
          </button>
        )}
      </div>
    </div>
  );
}

function Card({ title, body, tone, soft, demo: Demo, offset, t, onShow }: (typeof STEPS)[number] & { offset: number; t: number; onShow: () => void }) {
  const active = offset === 0;
  const away = offset === 2;
  // A card leaving the front freezes where it was, and rewinds only once it's out of sight.
  const held = useRef(0);
  if (active) held.current = t;
  else if (away) held.current = 0;

  return (
    <motion.article
      aria-hidden={!active}
      onClick={active ? undefined : onShow}
      initial={false}
      animate={{ x: `${(away ? 1.6 : offset) * 103}%`, scale: active ? 1 : 0.93, opacity: away ? 0 : active ? 1 : 0.45 }}
      transition={{ type: 'spring', stiffness: 110, damping: 20, opacity: { duration: 0.3 } }}
      className={cx(
        'absolute inset-y-0 left-4 right-4 mx-auto flex max-w-[1100px] flex-col overflow-hidden rounded-[28px] md:rounded-[36px] md:left-[7vw] md:right-[7vw] md:grid md:grid-cols-[1fr_1.1fr]',
        tone,
        !active && 'cursor-pointer',
        away && 'pointer-events-none',
      )}
    >
      <div className="relative z-10 flex flex-col p-6 pb-0 md:justify-end md:p-10 md:pr-0">
        <h3 className="serif-title text-balance text-[clamp(30px,4vw,56px)] leading-[1.02]">{title}</h3>
        <p className={cx('mt-3 max-w-[32ch] text-[15px] leading-relaxed md:mt-5 md:text-[17px]', soft)}>{body}</p>
      </div>
      <div aria-hidden className="relative min-h-0 flex-1">
        <Demo t={held.current} active={active} />
      </div>
    </motion.article>
  );
}

/** A reel standing up out of the card's bottom edge. */
function Standing({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute left-1/2 top-[7%] aspect-[9/16] w-[min(56%,250px)] -translate-x-1/2 overflow-hidden rounded-[28px] bg-black shadow-[0_30px_60px_-20px_rgba(0,0,0,.55)] [container-type:size] md:top-[9%] md:w-[min(64%,330px)]">
      {children}
    </div>
  );
}

const pill = 'absolute flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2.5 text-body font-medium shadow-[0_12px_30px_-8px_rgba(0,0,0,.5)] md:px-5 md:py-3 md:text-[15px]';

const LINK = 'tiktok.com/@kaito.frames';
const FOUND = [
  { text: '14 cuts per 10s', at: 'right-[5%] top-[34%]' },
  { text: 'Bold captions', at: 'left-[5%] top-[52%]' },
  { text: 'Zoom punch-ins', at: 'right-[5%] top-[70%]' },
];

function MatchDemo({ t, active }: DemoProps) {
  return (
    <>
      <Standing>
        <ReferenceLoop reference={references[0]} playing={active && t > 1.6} large />
      </Standing>
      <span className={cx(pill, 'left-1/2 top-[15%] min-w-[230px] -translate-x-1/2 bg-black/80 text-white backdrop-blur')}>
        <Link2 size={15} className="shrink-0" /> {LINK.slice(0, Math.floor(t * 18))}
      </span>
      {FOUND.map((f, i) => (
        <motion.span key={f.text} initial={false} animate={t > 1.9 + i * 0.55 ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.6 }} transition={{ type: 'spring', stiffness: 320, damping: 20 }} className={cx(pill, f.at, 'bg-white text-black')}>
          {f.text}
        </motion.span>
      ))}
    </>
  );
}

const FOOTAGE = media.filter((m) => m.kind === 'video');

/** Two columns of clips rolling past each other, being ticked off as they're used. */
function ClipsDemo({ t }: DemoProps) {
  return (
    <div className="absolute inset-0 flex justify-center gap-3 overflow-hidden px-6 md:gap-4 md:px-10">
      {[0, 1].map((col) => (
        <div key={col} className="w-[42%] max-w-[210px] space-y-3 md:space-y-4" style={{ transform: `translateY(${col ? -420 + t * 38 : -60 - t * 38}px)` }}>
          {[...FOOTAGE, ...FOOTAGE].map((_, i) => {
            const n = (i * 2 + col) % 7;
            return (
              <div key={i} className="relative aspect-[9/16] overflow-hidden rounded-[20px] bg-black">
                <Footage scene={FOOTAGE[(i + col * 2) % FOOTAGE.length].scene} time={2 + i} />
                <motion.span initial={false} animate={{ scale: t > 0.7 + n * 0.4 ? 1 : 0 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }} className="absolute right-2.5 top-2.5 grid size-7 place-items-center rounded-full bg-accent text-white">
                  <Check size={15} strokeWidth={3} />
                </motion.span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** The reel playing above its own timeline, which slides under a fixed playhead. */
function CutDemo({ t }: DemoProps) {
  const now = clamp(0.8 + t * 1.9, 0, total - 0.05);
  const px = 46;
  return (
    <div className="absolute inset-0 flex flex-col items-center gap-5 overflow-hidden pt-5 [mask-image:linear-gradient(90deg,transparent,#000_12%)] md:gap-7 md:pt-9">
      <div className="relative aspect-[9/16] min-h-0 flex-1 overflow-hidden rounded-[22px] bg-black [container-type:size]">
        <ReelScreen clips={sampleClips} tracks={tracks} time={now} w={360} h={640} />
        <span className="absolute inset-0 rounded-[22px] ring-1 ring-inset ring-white/15" />
      </div>
      <div className="relative w-full shrink-0 pb-6 md:pb-9">
        <div className="relative space-y-1.5" style={{ transform: `translateX(calc(40% - ${now * px}px))` }}>
          {tracks.map((track, row) => {
            const color = trackColors[track.id];
            return (
              <div key={track.id} className={cx('relative', track.id === 'video' ? 'h-14 md:h-[72px]' : 'h-6 md:h-8')}>
                {sampleClips
                  .filter((c) => c.track === track.id)
                  .map((c, i) => (
                    <motion.div
                      key={c.id}
                      initial={false}
                      animate={t > row * 0.18 + i * 0.14 ? { opacity: 1, y: 0 } : { opacity: 0, y: 40 }}
                      transition={SPRING}
                      style={{ left: c.start * px, width: c.duration * px - 4, background: `${color}40`, borderColor: `${color}C0` }}
                      className="absolute inset-y-0 overflow-hidden rounded-[10px] border"
                    >
                      {c.scene && (
                        <span className="absolute inset-0 opacity-60 mix-blend-luminosity">
                          <Footage scene={c.scene} time={c.inPoint + 1} width={200} height={90} />
                        </span>
                      )}
                      {c.track === 'audio' && <Wave color={color} />}
                      {c.track === 'text' && <span className="absolute inset-0 flex items-center truncate px-2.5 text-ui font-medium">{plain(c.text ?? '')}</span>}
                    </motion.div>
                  ))}
              </div>
            );
          })}
        </div>
        <div className="absolute -top-2 bottom-3 left-[40%] w-[2px] rounded-full bg-accent md:bottom-6" />
      </div>
    </div>
  );
}

const WAVE = Array.from({ length: 150 }, (_, i) => 22 + Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.31)) * 60);

function Wave({ color }: { color: string }) {
  return (
    <span className="absolute inset-x-2 inset-y-0 flex items-center gap-[2px]">
      {WAVE.map((h, i) => (
        <span key={i} className="flex-1 rounded-full" style={{ height: `${h}%`, background: color }} />
      ))}
    </span>
  );
}

const REQUESTS: { text: string; style: CaptionStyle; speed: number; at: string }[] = [
  { text: 'Make it faster', style: 'subtitle', speed: 2, at: 'left-[5%] top-[18%]' },
  { text: 'Bolder captions', style: 'punch', speed: 1, at: 'right-[5%] top-[34%]' },
  { text: 'Now a glass pill', style: 'pill', speed: 1, at: 'left-[5%] top-[80%]' },
];

function AskDemo({ t }: DemoProps) {
  const at = Math.min(REQUESTS.length - 1, Math.floor(t / 1.7));
  const now = REQUESTS[at];
  return (
    <>
      <Standing>
        <ReelScreen
          // Captions sit higher than usual here, clear of the card's bottom edge.
          clips={sampleClips.map((c) => (c.track === 'text' ? { ...c, captionStyle: now.style, transform: { ...c.transform, y: 0 } } : c))}
          tracks={tracks}
          // Loops inside one captioned shot, so every request has something to change.
          time={6.5 + ((t * now.speed) % 2.4)}
          w={360}
          h={640}
        />
      </Standing>
      {REQUESTS.map((r, i) => (
        <motion.span
          key={r.text}
          initial={false}
          animate={i > at || t < 0.3 ? { opacity: 0, scale: 0.6, y: 16 } : { opacity: 1, scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 320, damping: 20 }}
          className={cx(pill, r.at, i === at ? 'bg-black text-white' : 'bg-white text-black/70')}
        >
          {r.text}
        </motion.span>
      ))}
    </>
  );
}
