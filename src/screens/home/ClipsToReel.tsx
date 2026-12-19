import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { useRef, useState, type RefObject } from 'react';
import { Footage } from '../../components/Footage';
import { ReelScreen } from '../../components/ReelScreen';
import { clips, tracks } from '../../data/mock';
import { useLoopTime } from '../../hooks/useLoopTime';
import { totalDuration } from '../../lib/clips';
import type { SceneId } from '../../lib/scenes';

/** A tidy row of clips either side of the middle one. `slot` counts card widths from centre. */
const ROW: { slot: number; scene: SceneId; at: number }[] = [
  { slot: -3, scene: 'gauge', at: 5 },
  { slot: -2, scene: 'road', at: 4 },
  { slot: -1, scene: 'driver', at: 1 },
  { slot: 1, scene: 'waves', at: 3 },
  { slot: 2, scene: 'tunnel', at: 2 },
  { slot: 3, scene: 'vinyl', at: 6 },
];

/** Scroll scene: a row of clips closes up like a deck into one finished reel. */
export function ClipsToReel({ container }: { container: RefObject<HTMLDivElement | null> }) {
  const section = useRef<HTMLElement>(null);
  const still = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const { scrollYProgress: p } = useScroll({ container, target: section, offset: ['start start', 'end end'] });
  useMotionValueEvent(p, 'change', (v) => setPlaying(v > 0.05));

  const firstOpacity = useTransform(p, [0.4, 0.5], [1, 0]);
  const firstY = useTransform(p, [0.4, 0.52], ['0%', '-60%']);
  const secondOpacity = useTransform(p, [0.5, 0.6], [0, 1]);
  const secondY = useTransform(p, [0.48, 0.6], ['60%', '0%']);
  const reelScale = useTransform(p, [0.1, 0.65], [0.62, 1]);

  if (still)
    return (
      <section className="flex flex-col items-center gap-10 px-5 pt-32 text-center">
        <h2 className={H2}>All the clips you shot become the reel you wanted</h2>
        <Reel playing={false} />
      </section>
    );

  return (
    <section ref={section} className="relative h-[280vh]">
      <div className="sticky top-0 flex h-[100dvh] flex-col items-center justify-center gap-[4vh] overflow-hidden pt-16">
        <div className="grid place-items-center">
          <motion.h2 style={{ opacity: firstOpacity, y: firstY }} className={`px-5 text-center [grid-area:1/1] ${H2}`}>
            All the clips you shot
          </motion.h2>
          <motion.p style={{ opacity: secondOpacity, y: secondY }} className={`px-5 text-center [grid-area:1/1] ${H2}`}>
            become the reel you wanted
          </motion.p>
        </div>
        <div className="relative">
          {ROW.map((c) => (
            <RowClip key={c.slot} clip={c} p={p} />
          ))}
          <motion.div style={{ scale: reelScale }} className="relative z-10">
            <Reel playing={playing} />
          </motion.div>
        </div>
      </div>
    </section>
  );
}

const H2 = 'serif-title max-w-[16ch] text-balance text-[clamp(36px,4.6vw,66px)] leading-[1.03]';

function RowClip({ clip, p }: { clip: (typeof ROW)[number]; p: MotionValue<number> }) {
  // Outer clips start first and slide in behind the middle one.
  const far = Math.abs(clip.slot);
  const from = 0.1 + (3 - far) * 0.06;
  const to = from + 0.36;
  const x = useTransform(p, [from, to], [`${clip.slot * 66}%`, '0%']);
  const scale = useTransform(p, [from, to], [0.62, 0.6]);
  const dim = useTransform(p, [from, to], [0, 0.6]);
  return (
    <motion.div aria-hidden style={{ x, scale, zIndex: 4 - far }} className="absolute inset-0 overflow-hidden rounded-[28px] bg-black">
      <Footage scene={clip.scene} time={clip.at} width={270} height={480} />
      <motion.div style={{ opacity: dim }} className="absolute inset-0 bg-bg" />
      <div className="absolute inset-0 rounded-[28px] ring-1 ring-inset ring-white/10" />
    </motion.div>
  );
}

function Reel({ playing }: { playing: boolean }) {
  const t = useLoopTime(playing);
  return (
    <div aria-hidden className="relative aspect-[9/16] h-[min(60vh,140vw)] overflow-hidden rounded-[28px] bg-black shadow-[0_50px_90px_-40px_rgba(23,20,15,.75)]">
      <div className="size-full [container-type:size]">
        <ReelScreen clips={clips} tracks={tracks} time={(t + 0.8) % totalDuration(clips)} w={360} h={640} />
      </div>
    </div>
  );
}
