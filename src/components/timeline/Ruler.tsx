import { memo, useMemo } from 'react';
import { sizes } from '../../theme/tokens';

const STEPS = [0.5, 1, 2, 5, 10, 15, 30, 60];
const MIN_LABEL_GAP = 72;

interface Props {
  zoom: number;
  seconds: number;
}

/** Timecode ruler. Label spacing adapts to zoom. */
export const Ruler = memo(function Ruler({ zoom, seconds }: Props) {
  const ticks = useMemo(() => {
    if (!Number.isFinite(seconds) || seconds <= 0) return [];
    // Bound the DOM even for hour-long imports at maximum zoom.
    const spacing = STEPS.find((s) => s * zoom >= MIN_LABEL_GAP) ?? 60;
    const major = spacing * Math.ceil(seconds / (300 * spacing));
    const minor = major / 5;
    return Array.from({ length: Math.floor(seconds / minor) + 1 }, (_, i) => ({ t: i * minor, major: i % 5 === 0 }));
  }, [zoom, seconds]);

  return (
    <div aria-hidden className="relative overflow-hidden" style={{ height: sizes.ruler, width: seconds * zoom }}>
      {ticks.map(({ t, major }) => (
        <span key={t} className="absolute bottom-0 border-l border-muted/60" style={{ left: t * zoom, height: major ? 10 : 5 }}>
          {major && <span className="tnum absolute bottom-[9px] left-1 text-[10px] leading-none text-secondary">{format(t)}</span>}
        </span>
      ))}
    </div>
  );
});

function format(t: number) {
  const s = Math.floor(t);
  const half = t % 1 ? '.5' : '';
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}${half}`;
}
