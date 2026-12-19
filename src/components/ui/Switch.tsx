import { cx } from '../../lib/utils';

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="flex h-9 w-full items-center justify-between gap-2 rounded-button text-ui [@media(pointer:coarse)]:h-11">
      {label}
      <span
        className={cx('relative h-[22px] w-10 shrink-0 rounded-full transition-colors', checked ? 'bg-white' : 'bg-white/15')}
        style={{ boxShadow: 'inset 0 1px 3px rgba(0,0,0,.45), inset 0 0 0 1px rgba(255,255,255,.1)' }}
      >
        <span
          className={cx('absolute left-0.5 top-0.5 size-[18px] rounded-full transition-transform duration-200', checked ? 'translate-x-[18px] bg-black' : 'bg-white/80')}
          style={{ boxShadow: '0 2px 6px rgba(0,0,0,.4), inset 0 -2px 3px rgba(0,0,0,.12)' }}
        />
      </span>
    </button>
  );
}
