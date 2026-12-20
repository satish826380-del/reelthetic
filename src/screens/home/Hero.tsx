import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { FRAMES } from '../../components/ReelScreen';
import { PLAYABLE_STYLES } from '../../data/styles';
import { MOTION_STYLES } from '../../lib/motionStyles';
import { START_FX } from '../../lib/startFx';
import { cx } from '../../lib/utils';
import { RevealText, Rise } from './Reveal';

export type Jump = 'styles' | 'motion' | 'fine-tune';

/** The numbers in the opening, each a real count from the editor, and where it leads on the page. */
const STATS: { value: number; label: string; to?: Jump }[] = [
  { value: PLAYABLE_STYLES.length, label: 'Styles', to: 'styles' },
  { value: Object.keys(MOTION_STYLES).length, label: 'Motion templates', to: 'motion' },
  { value: START_FX.length, label: 'Opening effects' },
  { value: Object.keys(FRAMES).length, label: 'Formats' },
];

/** The tiles around the wheel, starting at the top: the styles, five times round (20 tiles, as before). */
const WHEEL = Array.from({ length: 20 }, (_, i) => PLAYABLE_STYLES[i % PLAYABLE_STYLES.length]);
/** Wheel radius, in tile sizes: just wide enough that neighbours don't touch. */
const RADIUS = 3.6;

/** The opening, laid out like a component library's: headline, counts, two actions, and a wheel of real templates. */
export function Hero({ onStart, onJump, second }: { onStart: () => void; onJump: (to: Jump) => void; second: { label: string; onClick: () => void } }) {
  return (
    <section aria-labelledby="hero-title" className="px-2 md:px-4">
      <div className="card-lift relative isolate overflow-hidden rounded-[28px] px-5 pb-[clamp(200px,22vw,300px)] pt-10 md:rounded-[36px] md:px-[34px] md:pt-9">
        <h1 id="hero-title" className="hero-title max-w-[17ch] text-[clamp(44px,5.7vw,80px)] leading-[1.04]">
          <RevealText text="Edit your clips like the reels you love" delay={0.05} />
        </h1>
        <Rise delay={0.35}>
          <p className="mt-4 text-[clamp(15px,1.3vw,17px)] text-white/70">Show us a reel. We cut your footage with the same pace, captions and transitions.</p>
        </Rise>

        <Rise delay={0.5} className="mt-10 flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <ul
            aria-label="What's in the editor"
            className="grid w-full grid-cols-2 overflow-hidden rounded-[18px] bg-white/[.05] shadow-[inset_0_1px_0_rgba(255,255,255,.07),inset_0_0_0_1px_rgba(255,255,255,.05)] sm:grid-cols-4 lg:w-auto lg:min-w-[520px]"
          >
            {STATS.map((s, i) => {
              const body = (
                <>
                  <span className="tnum block text-[clamp(26px,2.4vw,32px)] font-light leading-none tracking-[-0.04em]">{s.value}</span>
                  <span className="mt-2 block text-[13px] leading-tight text-white/55">{s.label}</span>
                </>
              );
              // Hairlines between cells: left on every cell but a row's first, top on the phone grid's second row.
              const cls = cx(
                'block h-full w-full px-4 py-4 text-left',
                i % 2 === 1 && 'border-l border-white/[.07]',
                i >= 2 && 'max-sm:border-t max-sm:border-white/[.07]',
                i === 2 && 'sm:border-l sm:border-white/[.07]',
              );
              return (
                <li key={s.label}>
                  {s.to ? (
                    <button type="button" onClick={() => onJump(s.to!)} className={cx(cls, 'transition-colors hover:bg-white/[.06]')}>
                      {body}
                    </button>
                  ) : (
                    <div className={cls}>{body}</div>
                  )}
                </li>
              );
            })}
          </ul>

          <div className="flex flex-col gap-4 lg:items-start">
            <p className="flex items-center gap-3 text-[14.5px] text-white/70">
              <span aria-hidden className="flex gap-1">
                {PLAYABLE_STYLES.map((st) => (
                  <img key={st.id} src={st.poster!} alt="" className="block size-7 rounded-[8px] object-cover ring-1 ring-white/15" />
                ))}
              </span>
              <span>
                <b className="font-semibold text-primary">{PLAYABLE_STYLES.length}</b> editing styles Claude can cut in
              </span>
            </p>
            <div className="flex flex-wrap gap-2.5">
              <button type="button" onClick={onStart} className="btn-primary h-12 px-7 !text-[16px]">
                Make a reel <ArrowRight size={16} aria-hidden />
              </button>
              <button type="button" onClick={second.onClick} className="btn-glass h-12 px-7 !text-[16px]">
                {second.label}
              </button>
            </div>
          </div>
        </Rise>

        <Arc />
      </div>
    </section>
  );
}

/** A slowly turning wheel of style edits whose top rises out of the card's bottom edge. Hover pauses it. */
function Arc() {
  const still = useReducedMotion();
  const step = 360 / WHEEL.length;
  return (
    <motion.div
      aria-hidden
      initial={still ? false : { y: 120, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 1.1, delay: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="pointer-events-none absolute inset-0 [--s:clamp(124px,15vw,208px)]"
    >
      <div className="wheel absolute left-1/2" style={{ top: `calc(100% + var(--s) * ${(RADIUS - 0.62).toFixed(2)})` }}>
        {WHEEL.map((style, i) => (
          <div
            key={i}
            className="absolute left-0 top-0 size-[var(--s)]"
            style={{ transform: `translate(-50%, -50%) rotate(${i * step}deg) translateY(calc(var(--s) * -${RADIUS}))` }}
          >
            <StyleTile id={style.id} name={style.name} />
          </div>
        ))}
      </div>
    </motion.div>
  );
}

/** One style edit, playing (muted) only while it is on screen. */
function StyleTile({ id, name }: { id: string; name: string }) {
  const still = useReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v || still) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.15 });
    io.observe(v);
    return () => io.disconnect();
  }, [still]);
  return (
    <div className="pointer-events-auto relative block size-full overflow-hidden rounded-[24%] bg-black shadow-[0_30px_50px_-18px_rgba(0,0,0,.85)] ring-1 ring-white/10 transition-transform duration-500 ease-out hover:-translate-y-3 hover:scale-[1.04]">
      <video ref={ref} muted playsInline loop preload="metadata" poster={`/styles/${id}.jpg`} src={`/styles/${id}.mp4`} className="size-full object-cover" />
      <span className="absolute bottom-[6%] left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-medium text-white/90 backdrop-blur-sm">{name}</span>
    </div>
  );
}
