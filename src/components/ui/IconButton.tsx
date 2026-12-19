import type { LucideIcon } from 'lucide-react';
import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cx } from '../../lib/utils';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: LucideIcon;
  label: string;
  /** Shown in the tooltip after the label, e.g. "S". */
  shortcut?: string;
  /** Set for toggles; leaves aria-pressed off when undefined. */
  active?: boolean;
  size?: 'sm' | 'md';
}

export const IconButton = forwardRef<HTMLButtonElement, Props>(function IconButton(
  { icon: Icon, label, shortcut, active, size = 'md', className, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={shortcut ? `${label} (${shortcut})` : label}
      className={cx(
        'grid shrink-0 place-items-center rounded-full transition-[background-color,color,transform] active:scale-90 disabled:pointer-events-none disabled:opacity-35',
        size === 'sm' ? 'size-6 [@media(pointer:coarse)]:size-8' : 'size-8 [@media(pointer:coarse)]:size-10',
        active ? 'bg-hover text-primary' : 'text-secondary hover:bg-raised hover:text-primary',
        className,
      )}
      {...rest}
    >
      <Icon size={size === 'sm' ? 13 : 16} strokeWidth={1.75} aria-hidden />
    </button>
  );
});
