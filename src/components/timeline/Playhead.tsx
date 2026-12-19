import { useEffect, useRef } from 'react';
import { clockTime, onClock } from '../../lib/clock';
import { timecode } from '../../lib/utils';
import { useDuration, useEditor } from '../../store/editor';
import { sizes } from '../../theme/tokens';

/** Record-red line with a triangular handle. Dragging the handle scrubs. */
export function Playhead({ onScrub, offset }: { onScrub: (e: React.PointerEvent) => void; offset: number }) {
  // The aria value follows the store (at most ~10 updates a second); the line itself follows the clock every frame.
  const playhead = useEditor((s) => s.playhead);
  const zoom = useEditor((s) => s.zoom);
  const total = useDuration();
  const { step } = useEditor.getState();
  const line = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const move = (t: number) => {
      if (line.current) line.current.style.transform = `translateX(${offset + t * zoom}px)`;
    };
    move(clockTime());
    return onClock(move);
  }, [offset, zoom]);

  return (
    <div ref={line} className="pointer-events-none absolute inset-y-0 left-0 z-[25] will-change-transform" style={{ transform: `translateX(${offset + clockTime() * zoom}px)` }}>
      <div className="absolute inset-y-0 -left-px w-[2px] bg-accent" style={{ top: sizes.ruler - 10 }} />
      <div
        role="slider"
        tabIndex={0}
        aria-label="Playhead"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={playhead}
        aria-valuetext={timecode(playhead)}
        onPointerDown={onScrub}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            step((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 10 : 1));
          }
        }}
        className="pointer-events-auto absolute top-0 grid h-7 w-5 -translate-x-1/2 cursor-ew-resize touch-none place-items-end justify-center rounded"
      >
        <svg width="13" height="12" viewBox="0 0 13 12" aria-hidden className="fill-accent">
          <path d="M1.5 0h10A1.5 1.5 0 0 1 12.6 2.4L7.3 11a1 1 0 0 1-1.6 0L.4 2.4A1.5 1.5 0 0 1 1.5 0Z" />
        </svg>
      </div>
    </div>
  );
}
