import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from './Logo';
import { Wordmark } from './Wordmark';

/** The frame of /privacy and /terms: plain text at a comfortable width. */
export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <div className="h-[100dvh] overflow-y-auto bg-bg text-primary">
      <header className="mx-auto flex h-16 max-w-[760px] items-center justify-between px-4 md:px-6">
        <Link href="/" rel="home" className="tap inline-flex items-center gap-2 rounded-md text-[23px]"><Logo /><Wordmark /></Link>
        <nav aria-label="Legal" className="flex gap-1">
          <Link href="/privacy" className="btn-ghost h-9 px-3 !text-[14px]">Privacy</Link>
          <Link href="/terms" className="btn-ghost h-9 px-3 !text-[14px]">Terms</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-[760px] px-4 pb-24 pt-8 md:px-6">
        <h1 className="hero-title text-[clamp(36px,5vw,56px)] leading-[1.05]">{title}</h1>
        <p className="mt-3 text-[14px] text-secondary">Last updated {updated}</p>
        <div className="mt-8 space-y-8 text-[15.5px] leading-relaxed text-white/80">{children}</div>
      </main>
    </div>
  );
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-[19px] font-semibold text-primary">{title}</h2>
      <div className="mt-2.5 space-y-3 [&_li]:mt-1.5 [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
    </section>
  );
}

/** NEXT_PUBLIC_SUPPORT_EMAIL is the address people may write to. Without it, point to the one Google shows. */
export function Contact() {
  const email = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;
  return email ? <a href={`mailto:${email}`} className="text-accent-hover underline underline-offset-2">{email}</a> : <>the support address shown on the Google sign-in screen</>;
}
