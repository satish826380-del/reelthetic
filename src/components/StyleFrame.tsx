import Link from 'next/link';
import type { ReactNode } from 'react';
import { stylePath, type FullStyle } from '../data/stylePages';
import { Logo } from './Logo';
import { AccountNav } from './ProfileMenu';
import { Wordmark } from './Wordmark';

/** The frame of /editing-styles and each style's page. */
export function StyleFrame({ children }: { children: ReactNode }) {
  return (
    <div className="h-[100dvh] overflow-y-auto bg-bg text-primary">
      <header className="sticky top-0 z-30 bg-bg/80 backdrop-blur-xl">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-[1100px] items-center justify-between px-4 md:px-6">
          <Link href="/" rel="home" className="tap inline-flex items-center gap-2 rounded-md text-[23px]"><Logo /><Wordmark /></Link>
          <AccountNav />
        </nav>
      </header>
      <main className="mx-auto max-w-[1100px] px-4 pb-20 pt-6 md:px-6 md:pt-10">{children}</main>
      <footer className="mx-auto flex max-w-[1100px] flex-wrap gap-x-5 gap-y-1 border-t border-line px-4 py-6 text-[14px] text-white/60 md:px-6">
        {[['/editing-styles', 'All styles'], ['/pricing', 'Pricing'], ['/help', 'Help'], ['/privacy', 'Privacy'], ['/terms', 'Terms']].map(([to, label]) => (
          <Link key={to} href={to} className="tap inline-flex items-center hover:text-primary">{label}</Link>
        ))}
      </footer>
    </div>
  );
}

/** Styles as a grid of pictures, each a link to its page. */
export function StyleLinks({ styles, className }: { styles: FullStyle[]; className: string }) {
  return (
    <ul className={className}>
      {styles.map((s) => (
        <li key={s.id}>
          <Link href={stylePath(s.id)} className="group block rounded-[16px]">
            <img src={s.poster} alt={`Example of the ${s.name} style`} width={478} height={850} loading="lazy" className="aspect-[9/16] h-auto w-full rounded-[14px] object-cover ring-1 ring-white/10 transition-opacity group-hover:opacity-85" />
            <span className="mt-2.5 block text-[15px] font-medium leading-snug">{s.title}</span>
            <span className="mt-0.5 block text-[13px] text-white/55">{s.tag}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
