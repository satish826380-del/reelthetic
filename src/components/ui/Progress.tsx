import { cx } from '../../lib/utils';

/** A labelled bar with a Cancel button. `value` is 0–1, or null when there's no telling. */
export function Progress({ label, value, onCancel }: { label: string; value: number | null; onCancel: () => void }) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-baseline justify-between text-ui" aria-live="polite">
        <span>{label}…</span>
        {value !== null && <span className="tnum text-secondary">{Math.round(value * 100)}%</span>}
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value === null ? undefined : Math.round(value * 100)}
        className="h-1.5 overflow-hidden rounded-full bg-white/10"
      >
        <div className={cx('h-full rounded-full bg-primary transition-[width] duration-200', value === null && 'w-1/3 animate-pulse')} style={value === null ? undefined : { width: `${value * 100}%` }} />
      </div>
      <button type="button" className="btn-outline h-9 w-full" onClick={onCancel}>
        Cancel
      </button>
    </div>
  );
}
