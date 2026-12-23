import { cx } from '../lib/utils';

/** The mascot, shown beside the name. The browser tab and home-screen icons are the same picture (src/app/icon.png, apple-icon.png, favicon.ico). */
export function Logo({ className }: { className?: string }) {
  return <img src="/logo.png" alt="" width={36} height={36} className={cx('size-9 shrink-0', className)} />;
}
