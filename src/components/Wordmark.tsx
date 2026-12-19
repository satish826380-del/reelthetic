import { cx } from '../lib/utils';

/** The name, set in the serif. `short` drops to "r." on tiny screens. */
export function Wordmark({ className, short }: { className?: string; short?: boolean }) {
  return (
    <span className={cx('font-serif font-[480] leading-none tracking-[-0.035em]', className)}>
      {short ? (
        <>
          <span className="min-[360px]:hidden">r.</span>
          <span className="hidden min-[360px]:inline">reelthetic</span>
        </>
      ) : (
        'reelthetic'
      )}
    </span>
  );
}
