import { motion, useReducedMotion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { ReferenceLoop } from '../../components/ReferenceLoop';
import { cx, shortTime } from '../../lib/utils';
import { useEditor } from '../../store/editor';

const SPRING = { type: 'spring', stiffness: 260, damping: 30 } as const;
const MAX_STRIPS = 4;
/** How long each reel stays open before the next one takes over. */
const STAY = 2200;

/** Tallest reel whose strips still fit across the screen. */
function measure() {
  const vw = window.innerWidth;
  const wide = vw >= 900;
  const gap = wide ? 8 : 6;
  const strip = wide ? 44 : 34;
  const widest = vw - 40 - (MAX_STRIPS - 1) * (strip + gap);
  const height = Math.round(Math.min(wide ? 520 : 460, (widest * 16) / 9));
  return { gap, strip, height, open: Math.round((height * 9) / 16) };
}

/** Reference reels side by side: one is open and playing, the rest are slim strips. Moves along by itself. */
export function ReelAccordion({ activeId, onPick }: { activeId: string; onPick: (id: string) => void }) {
  const all = useEditor((s) => s.references);
  const still = useReducedMotion();
  const [size, setSize] = useState(measure);
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState('');

  useEffect(() => {
    const on = () => setSize(measure());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  // Never drop the chosen reel when there are more references than strips.
  const at = all.findIndex((r) => r.id === activeId);
  const from = Math.max(0, Math.min(at - MAX_STRIPS + 1, all.length - MAX_STRIPS));
  const reels = all.slice(from, from + MAX_STRIPS);

  // Stops only while the visitor has paused, by pressing the open reel.
  useEffect(() => {
    if (still || paused || all.length < 2) return;
    const id = setTimeout(() => onPick(all[(at + 1) % all.length].id), STAY);
    return () => clearTimeout(id);
  }, [still, paused, all, at, onPick]);

  return (
    <div className="flex justify-center" style={{ gap: size.gap, height: size.height, width: size.open + (reels.length - 1) * (size.strip + size.gap) }}>
      {reels.map((r, i) => {
        const open = r.id === activeId;
        return (
          <motion.button
            key={r.id}
            type="button"
            aria-pressed={open}
            aria-label={open ? `${r.title}. Play or pause` : `Show ${r.title}`}
            onClick={() => {
              setPaused(open && !paused);
              onPick(r.id);
            }}
            onHoverStart={() => setHover(r.id)}
            onHoverEnd={() => setHover('')}
            initial={{ width: size.strip, clipPath: 'inset(100% 0% 0% 0% round 24px)', y: 40 }}
            animate={{ width: open ? size.open : size.strip + (hover === r.id ? 8 : 0), clipPath: 'inset(0% 0% 0% 0% round 24px)', y: 0 }}
            transition={{
              width: SPRING,
              clipPath: { duration: 1, delay: 0.35 + i * 0.09, ease: [0.16, 1, 0.3, 1] },
              y: { duration: 1, delay: 0.35 + i * 0.09, ease: [0.16, 1, 0.3, 1] },
            }}
            className="relative h-full shrink-0 overflow-hidden rounded-[24px] bg-panel text-left"
          >
            {/* Fixed at full width, so a strip is a window onto the reel rather than a squeezed copy. */}
            <span className="absolute inset-y-0 left-1/2 block -translate-x-1/2" style={{ width: size.open }}>
              <ReferenceLoop reference={r} playing={open && !paused && !still} large />
            </span>
            <span aria-hidden className={cx('absolute inset-0 bg-black transition-opacity duration-500', open ? 'opacity-0' : hover === r.id ? 'opacity-20' : 'opacity-50')} />
            <motion.span aria-hidden initial={false} animate={{ opacity: open ? 1 : 0, y: open ? 0 : 12 }} transition={{ duration: 0.35, delay: open ? 0.2 : 0 }} className="absolute inset-x-0 bottom-0 block bg-gradient-to-t from-black/90 via-black/55 to-transparent p-5 pt-20">
              <span className="block whitespace-nowrap text-[17px] font-semibold tracking-heading">{r.title}</span>
              <span className="tnum mt-1 block whitespace-nowrap text-ui text-white/75">
                {r.handle}, {shortTime(r.duration)}
              </span>
              <span className="mt-1 block truncate text-ui text-white/75">{r.tags.join(', ')}</span>
            </motion.span>
            <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[24px] ring-1 ring-inset ring-white/15" />
          </motion.button>
        );
      })}
    </div>
  );
}
