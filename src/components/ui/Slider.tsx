import { useState } from 'react';
import { clamp, cx, round } from '../../lib/utils';

interface RangeProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  className?: string;
  valueText?: string;
}

export function Range({ label, value, min, max, step, onChange, className, valueText }: RangeProps) {
  return (
    <input
      type="range"
      aria-label={label}
      aria-valuetext={valueText}
      value={value}
      min={min}
      max={max}
      step={step}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ '--fill': `${((clamp(value, min, max) - min) / (max - min)) * 100}%` } as React.CSSProperties}
      className={cx('slider', className)}
    />
  );
}

interface NumberProps extends Omit<RangeProps, 'valueText'> {
  unit?: string;
}

export function NumberInput({ label, value, min, max, step, onChange, unit, className }: NumberProps) {
  const places = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? String(round(value, places));

  const commit = () => {
    if (draft === null) return;
    const n = parseFloat(draft);
    if (Number.isFinite(n)) onChange(clamp(n, min, max));
    setDraft(null);
  };

  return (
    <span className={cx('relative block', className)}>
      <input
        inputMode="decimal"
        aria-label={unit ? `${label} (${unit})` : label}
        value={shown}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') setDraft(null);
          if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
            e.preventDefault();
            const by = step * (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
            onChange(clamp(round(value + by, 3), min, max));
            setDraft(null);
          }
        }}
        className={cx('field tnum h-7 text-right', unit && 'pr-6')}
      />
      {unit && (
        <span aria-hidden className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-2xs text-secondary">
          {unit}
        </span>
      )}
    </span>
  );
}

/** Label, slider and number field on one row. */
export function SliderRow(props: NumberProps) {
  return (
    <div className="grid grid-cols-[64px_1fr_64px] items-center gap-2.5">
      <span className="label">{props.label}</span>
      <Range {...props} className="" valueText={`${round(props.value)}${props.unit ?? ''}`} />
      <NumberInput {...props} className="" />
    </div>
  );
}
