import { useId } from 'react';
import { motion } from 'framer-motion';
import { cx } from '../../lib/utils';

interface Props<T extends string> {
  label: string;
  value: T;
  options: readonly T[];
  onChange: (value: T) => void;
  className?: string;
  /** Display names; falls back to the option itself. */
  names?: Partial<Record<T, string>>;
}

export function Segmented<T extends string>({ label, value, options, onChange, className, names }: Props<T>) {
  const id = useId();
  const onKeyDown = (e: React.KeyboardEvent) => {
    const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    e.preventDefault();
    const i = (options.indexOf(value) + dir + options.length) % options.length;
    onChange(options[i]);
    (e.currentTarget.children[i] as HTMLElement).focus();
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx('flex rounded-full border border-line bg-well p-0.5', className)}
    >
      {options.map((o) => (
        <button
          key={o}
          type="button"
          role="radio"
          aria-checked={o === value}
          tabIndex={o === value ? 0 : -1}
          onClick={() => onChange(o)}
          className={cx(
            'tnum relative h-7 flex-1 whitespace-nowrap rounded-full px-3 text-ui font-medium transition-colors',
            o === value ? 'text-primary' : 'text-secondary hover:text-primary',
          )}
        >
          {o === value && <motion.span layoutId={id} className="absolute inset-0 rounded-full" style={{ background: 'linear-gradient(180deg, #2A2A2D, #3A3A3E)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,.22), 0 1px 3px rgba(0,0,0,.5)' }} transition={{ type: 'spring', stiffness: 500, damping: 38 }} />}
          <span className="relative">{names?.[o] ?? o}</span>
        </button>
      ))}
    </div>
  );
}
