import { useState } from 'react';
import { Footage } from '../../components/Footage';
import { ReferenceLoop } from '../../components/ReferenceLoop';
import { useEditor } from '../../store/editor';
import type { Reference } from '../../types';

const COPIES = [0, 1, 2];

/** Two rows of reels drifting in opposite directions. Hover stops the row and plays the reel. */
export function ReelWall({ onPick }: { onPick: (id: string) => void }) {
  const references = useEditor((s) => s.references);
  return (
    <div className="marquee-fade mt-8 w-screen space-y-3 pb-16 md:space-y-4">
      <Row reels={references} onPick={onPick} />
      <Row reels={[...references].reverse()} onPick={onPick} reverse />
    </div>
  );
}

function Row({ reels, onPick, reverse }: { reels: Reference[]; onPick: (id: string) => void; reverse?: boolean }) {
  // Only the first set is real to keyboards and screen readers; the rest fill the loop.
  const half = COPIES.flatMap((n) => reels.map((r) => ({ r, n })));
  return (
    <div className="marquee flex w-max" style={reverse ? { animationDirection: 'reverse' } : undefined}>
      {[false, true].map((second) => (
        <ul key={String(second)} className="flex gap-3 pr-3 md:gap-4 md:pr-4">
          {half.map(({ r, n }) => (
            <WallCard key={r.id + n} reference={r} take={n} decorative={second || n > 0 || !!reverse} onPick={() => onPick(r.id)} />
          ))}
        </ul>
      ))}
    </div>
  );
}

function WallCard({ reference, take, decorative, onPick }: { reference: Reference; take: number; decorative: boolean; onPick: () => void }) {
  const [on, setOn] = useState(false);
  return (
    <li aria-hidden={decorative}>
      <button
        type="button"
        tabIndex={decorative ? -1 : 0}
        aria-label={`Make a reel like ${reference.title}`}
        onClick={onPick}
        onPointerEnter={(e) => e.pointerType === 'mouse' && setOn(true)}
        onPointerLeave={() => setOn(false)}
        className="group relative block aspect-[9/16] w-[132px] overflow-hidden rounded-[18px] bg-black transition-transform duration-500 ease-out hover:-translate-y-1 md:w-[180px]"
      >
        <span className="block size-full transition-transform duration-700 group-hover:scale-105">
          {on || reference.videoUrl ? (
            <ReferenceLoop reference={reference} playing={on} />
          ) : (
            <Footage scene={reference.scenes[take % reference.scenes.length]} time={2 + take * 2} />
          )}
        </span>
        <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-3 pt-12 text-left text-[13px] font-semibold text-white opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
          {reference.title}
        </span>
        <span aria-hidden className="pointer-events-none absolute inset-0 rounded-[18px] ring-1 ring-inset ring-white/10 transition-shadow group-hover:ring-2 group-hover:ring-accent" />
      </button>
    </li>
  );
}
