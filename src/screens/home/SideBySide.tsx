import { useReducedMotion } from 'framer-motion';
import { Pause, Play } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { ReelScreen } from '../../components/ReelScreen';
import { references, tracks } from '../../data/mock';
import { presetOf } from '../../lib/captions';
import { cx, shortTime } from '../../lib/utils';
import { sampleCut, shotLengths, TRANSITION_NAMES } from './sampleCut';
import { useClock, useInView } from './useClock';

const LENGTH = 12;
const PAIR = [references[2], references[0]];

/** The same five clips cut to two different reels, on one shared playhead. */
export function SideBySide() {
  const root = useRef<HTMLElement>(null);
  const inView = useInView(root, 0.35);
  const still = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const playing = inView && !paused && !still;
  const [time, setTime] = useClock(playing, LENGTH, 4.2);

  return (
    <section ref={root} aria-labelledby="pair-title" className="mx-auto max-w-[1440px] px-3 pt-24 md:px-6 md:pt-32">
      <div>
        <h2 id="pair-title" className="serif-title text-[clamp(34px,3.6vw,48px)] leading-[1.05] text-center mx-auto max-w-[22ch]">
          Same clips. Two different reels.
        </h2>
        <p className="mx-auto mt-3 max-w-[56ch] text-center text-[15px] leading-[1.55] text-white/60">
          The reel you match decides how long each shot lasts, how the captions look and how one shot moves into the next. These are the same five sample clips, cut twice.
        </p>
      </div>

      <div className="mt-12 grid gap-4 sm:grid-cols-2 md:gap-6">
        {PAIR.map((r) => (
          <Cut key={r.id} reference={r} time={time} />
        ))}
      </div>

      <div className="mx-auto mt-8 flex max-w-[640px] items-center gap-3 rounded-full bg-white/[.04] p-1.5 pr-5 shadow-rim">
        <button
          type="button"
          onClick={() => setPaused(!paused)}
          aria-label={paused || still ? 'Play both cuts' : 'Pause both cuts'}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-bg transition-transform active:scale-95"
        >
          {paused || still ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
        </button>
        <input
          type="range"
          aria-label="Playhead for both cuts"
          min={0}
          max={LENGTH}
          step={0.01}
          value={time}
          onChange={(e) => {
            setPaused(true);
            setTime(Number(e.target.value));
          }}
          className="slider flex-1"
          style={{ '--fill': `${(time / LENGTH) * 100}%` } as React.CSSProperties}
        />
        <span className="tnum w-[84px] shrink-0 text-right text-[14px] text-white/55">
          {shortTime(time)} / {shortTime(LENGTH)}
        </span>
      </div>
    </section>
  );
}

function Cut({ reference, time }: { reference: (typeof PAIR)[number]; time: number }) {
  const clips = useMemo(() => sampleCut(reference, LENGTH), [reference]);
  const shots = shotLengths(clips);
  const longest = Math.max(...shots);
  let at = 0;
  return (
    <figure className="card-lift rounded-[24px] p-3 md:p-5">
      <div className="relative mx-auto aspect-[9/16] w-full max-w-[min(290px,72vw)] overflow-hidden rounded-[20px] bg-black [container-type:size]">
        <ReelScreen clips={clips} tracks={tracks} time={time} w={360} h={640} />
      </div>
      <figcaption className="mt-5 px-1">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <span className="text-[17px] font-semibold">Matched to “{reference.title}”</span>
          <span className="text-[13px] text-white/55">Sample</span>
        </div>
        <p className="mt-1 text-[14px] text-white/55">
          {reference.pace} cuts per 10 s · {presetOf(reference.style.captionStyle).name} captions · {TRANSITION_NAMES[reference.style.transition]}
        </p>
        <div aria-hidden className="relative mt-4 flex h-14 items-end gap-[3px]">
          {shots.map((s, i) => {
            const from = at;
            at += s;
            const live = time >= from && time < at;
            return (
              <span
                key={i}
                style={{ height: `${Math.max(18, (s / longest) * 100)}%`, flexGrow: s }}
                className={cx('hatch block rounded-[3px] border transition-colors', live ? 'border-accent bg-accent/15 text-accent' : 'border-white/15 text-white/20')}
              />
            );
          })}
          <span className="absolute inset-y-0 w-[2px] rounded-full bg-accent" style={{ left: `${(time / LENGTH) * 100}%` }} />
        </div>
      </figcaption>
    </figure>
  );
}
