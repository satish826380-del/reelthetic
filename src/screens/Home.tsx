import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion, useInView, useMotionValueEvent, useScroll } from 'framer-motion';
import { Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ProfileMenu } from '../components/ProfileMenu';
import { Wordmark } from '../components/Wordmark';
import { go, href } from '../lib/router';
import { cx } from '../lib/utils';
import { useSession } from '../store/session';
import { Compare } from './home/Compare';
import { Hero } from './home/Hero';
import { HowToUse } from './home/HowToUse';
import { Library } from './home/Library';
import { RevealText } from './home/Reveal';
import { Bento, Faq, Loop, LookPlayer, Looks, Steps } from './home/Showcase';
import { PLAYABLE_STYLES } from '../data/styles';

/** The caption card in the footer. It brings about twenty font files, so it loads only when the footer is in view. */
const RollLook = dynamic(() => import('./home/RollLook'), { ssr: false, loading: () => <RollLookSpace /> });

const NAV = [
  { id: 'start', label: 'How to use' },
  { id: 'library', label: 'Library' },
  { id: 'features', label: 'Features' },
  { id: 'how', label: 'How it works' },
  { id: 'styles', label: 'Styles' },
  { id: 'faq', label: 'FAQ' },
];

export function Home() {
  const user = useSession((s) => s.user);
  const page = useRef<HTMLDivElement>(null);
  const start = () => go(user ? 'app' : 'signup');
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  const to = (id: string) => () => scrollTo(id);
  const footer = useRef<HTMLElement>(null);
  const footerSeen = useInView(footer, { once: true });
  const { scrollY } = useScroll({ container: page });
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState('');
  /** The section menu on phones and small tablets, where the row of links doesn't fit. */
  const [menu, setMenu] = useState(false);
  const header = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menu) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMenu(false);
      menuButton.current?.focus();
    };
    const outside = (e: PointerEvent) => !header.current?.contains(e.target as Node) && setMenu(false);
    addEventListener('keydown', key);
    addEventListener('pointerdown', outside);
    return () => {
      removeEventListener('keydown', key);
      removeEventListener('pointerdown', outside);
    };
  }, [menu]);
  useMotionValueEvent(scrollY, 'change', (y) => {
    setScrolled(y > 12);
    const passed = NAV.filter((n) => (document.getElementById(n.id)?.getBoundingClientRect().top ?? 1e9) < 140);
    setActive(passed.length ? passed[passed.length - 1].id : '');
  });

  const navLink = 'flex h-8 items-center rounded-full px-3.5 text-[14px] text-white/70 transition-colors hover:text-primary';

  return (
    <div ref={page} className="relative h-[100dvh] overflow-y-auto overflow-x-clip bg-bg">
      <header ref={header} className={cx('sticky top-0 z-40 transition-[background-color,backdrop-filter] duration-300', menu ? 'bg-bg' : scrolled && 'bg-bg/80 backdrop-blur-xl')}>
        <nav aria-label="Main" className="mx-auto grid h-16 max-w-[1440px] grid-cols-[1fr_auto] items-center gap-3 px-4 md:px-6 lg:grid-cols-[1fr_auto_1fr]">
          <Link href={href('home')} rel="home" className="flex items-center gap-2.5 justify-self-start rounded-md text-[23px]">
            <Logo />
            <Wordmark />
          </Link>
          <div className="hidden items-center gap-0.5 rounded-full bg-[linear-gradient(180deg,#040404,#171717)] p-1 shadow-[inset_0_8px_10px_rgba(255,255,255,.08),0_0_0_1px_rgba(255,255,255,.09)] lg:flex">
            {NAV.map((n) => (
              <button key={n.id} type="button" onClick={to(n.id)} aria-current={active === n.id ? 'location' : undefined} className={cx(navLink, 'relative', active === n.id && '!text-primary')}>
                {active === n.id && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-full bg-[linear-gradient(180deg,#262628,#38383B)] shadow-[inset_0_1px_0_rgba(255,255,255,.2)]" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                <span className="relative">{n.label}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 justify-self-end">
            {user ? (
              <>
                <Link href={href('app')} className="btn-primary h-9 px-4 !text-[14px] max-[399px]:hidden">Dashboard</Link>
                <ProfileMenu />
              </>
            ) : (
              <>
                <Link href={href('signin')} className="btn-ghost h-9 px-3 !text-[14px] max-sm:hidden">Sign in</Link>
                <Link href={href('signup')} className="btn-primary h-9 px-4 !text-[14px]"><span>Sign up<span className="max-[359px]:hidden"> free</span></span></Link>
              </>
            )}
            <button
              ref={menuButton}
              type="button"
              aria-label={menu ? 'Close menu' : 'Open menu'}
              aria-expanded={menu}
              aria-controls="site-menu"
              onClick={() => setMenu(!menu)}
              className="-mr-2 grid size-11 place-items-center rounded-full text-white/80 transition-colors hover:text-primary lg:hidden"
            >
              {menu ? <X size={21} aria-hidden /> : <Menu size={21} aria-hidden />}
            </button>
          </div>
        </nav>
        {menu && (
          <nav id="site-menu" aria-label="Sections" className="absolute inset-x-0 top-full max-h-[calc(100dvh-64px)] overflow-y-auto border-b border-line bg-bg px-4 pb-4 pt-1 shadow-float md:px-6 lg:hidden">
            {NAV.map((n) => (
              <button
                key={n.id}
                type="button"
                aria-current={active === n.id ? 'location' : undefined}
                onClick={() => {
                  setMenu(false);
                  scrollTo(n.id);
                }}
                className={cx('flex h-12 w-full items-center border-b border-white/[.07] text-left text-[16px] last:border-0', active === n.id ? 'text-primary' : 'text-white/70')}
              >
                {n.label}
              </button>
            ))}
            {!user && <Link href={href('signin')} className="btn-glass mt-3 h-11 w-full !text-[15px] sm:hidden">Sign in</Link>}
          </nav>
        )}
      </header>

      <main>
        <Hero onStart={start} onStyles={to('library')} second={user ? { label: 'How to use', onClick: to('start') } : { label: 'Sign up', onClick: () => go('signup') }} />
        <Library />
        <Compare />
        <HowToUse onStart={start} />
        <Steps />
        <Bento onStart={start} />
        <Loop />
        <LookPlayer />
        <Looks />
        <Faq />
        <section aria-labelledby="end-title" className="flex flex-col items-center gap-7 overflow-hidden px-5 pt-16 text-center md:pt-32">
          <h2 id="end-title" className="serif-title max-w-[16ch] text-[clamp(38px,5vw,72px)] leading-[1.02]">
            <RevealText inView text="Your next reel is one take away" />
          </h2>
          <p className="max-w-[44ch] text-[15.5px] text-white/60">Upload a raw clip, pick a style and let Claude cut it. You keep the final say.</p>
          <button type="button" onClick={start} className="btn-primary h-12 px-7 !text-[15.5px]">
            Make a reel
          </button>
        </section>
      </main>

      <footer ref={footer} className="px-2 pb-[max(8px,env(safe-area-inset-bottom))] pt-10 md:px-4 md:pb-4">
        <div className="grid gap-2 rounded-[28px] bg-[linear-gradient(180deg,rgba(40,108,255,.28)_0%,rgba(6,20,42,.62)_100%)] p-2 shadow-[inset_0_0_0_1px_rgba(90,160,255,.28),inset_0_1px_0_rgba(160,200,255,.3)] md:rounded-[32px] lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
          <div className="relative flex min-h-[340px] flex-col overflow-hidden rounded-[22px] bg-[linear-gradient(180deg,#F1F3FF_0%,#DCE2FF_55%,#BCC8FF_100%)] p-5 text-ink md:rounded-[26px]">
            <Wordmark className="text-[22px]" />
            <div aria-hidden className="relative mt-auto">
              <p className="font-serif text-[clamp(52px,17vw,64px)] md:text-[clamp(60px,7.4vw,104px)] leading-[0.85] tracking-[-0.05em] text-ink/90 [text-shadow:0_18px_30px_rgba(40,60,140,.25)]">reelthetic</p>
              <div className="mt-[-0.6em] flex justify-between px-1">
                {[...PLAYABLE_STYLES, ...PLAYABLE_STYLES.slice(0, 2)].map(({ id, poster }, i) => (
                  <img key={`${id}-${i}`} src={poster!} alt="" className="size-[clamp(36px,4.4vw,52px)] rounded-full max-md:aspect-square max-md:h-auto max-md:w-0 max-md:min-w-0 max-md:max-w-[44px] max-md:flex-1 max-md:self-start object-cover shadow-[0_10px_18px_-6px_rgba(20,30,80,.55)] ring-2 ring-white/80" style={{ transform: `translateY(${i % 2 ? 6 : -4}px)` }} />
                ))}
              </div>
            </div>
            <div className="mt-8 flex flex-wrap items-end justify-between gap-4">
              <p className="font-serif text-[19px] leading-[1.2] tracking-[-0.02em]">
                Edit like the reels you love.
                <br />
                <span className="text-ink/55">Made from your own clips.</span>
              </p>
              <button type="button" onClick={start} className="btn h-10 bg-ink px-5 !text-[14px] text-white hover:bg-black">
                Make a reel
              </button>
            </div>
          </div>

          <div className="flex flex-col gap-2 p-3 md:p-5">
            <nav aria-label="Footer" className="grid grid-cols-2 gap-x-6 gap-y-8 text-[14px] sm:grid-cols-4">
              <FooterCol title="Library">
                <FooterLink onClick={to('library')} count={PLAYABLE_STYLES.length}>Styles</FooterLink>
              </FooterCol>
              <FooterCol title="Learn">
                <FooterLink onClick={to('features')}>Features</FooterLink>
                <FooterLink onClick={to('how')}>How it works</FooterLink>
                <FooterLink onClick={to('faq')}>Questions</FooterLink>
              </FooterCol>
              <FooterCol title="Styles">
                <FooterLink onClick={to('looks')}>Watch a style</FooterLink>
                <FooterLink onClick={to('styles')}>All styles</FooterLink>
              </FooterCol>
              <FooterCol title="Account">
                {user ? (
                  <Link href={href('app')} className="tap inline-flex items-center text-white/85 hover:text-white">Dashboard</Link>
                ) : (
                  <>
                    <Link href={href('signin')} className="tap inline-flex items-center text-white/85 hover:text-white">Sign in</Link>
                    <Link href={href('signup')} className="tap inline-flex items-center text-white/85 hover:text-white">Sign up</Link>
                  </>
                )}
                <Link href="/pricing" className="tap inline-flex items-center text-white/85 hover:text-white">Pricing</Link>
                <Link href="/privacy" className="tap inline-flex items-center text-white/85 hover:text-white">Privacy</Link>
                <Link href="/terms" className="tap inline-flex items-center text-white/85 hover:text-white">Terms</Link>
              </FooterCol>
            </nav>
            <div className="mt-auto grid gap-2 sm:grid-cols-2">
              {footerSeen ? <RollLook onOpen={to('library')} /> : <RollLookSpace />}
              <div className="flex flex-col rounded-[18px] bg-black/25 p-4 shadow-[inset_0_0_0_1px_rgba(120,170,255,.16)]">
                <p className="text-[14px] font-medium">Ready when you are</p>
                <p className="mb-4 mt-1 text-[13px] leading-relaxed text-white/60">Sign up, connect Claude once, then send it a video and name a style.</p>
                <button type="button" onClick={start} className="btn mt-auto h-9 self-start bg-white px-4 !text-[13px] text-ink hover:bg-white/90">
                  Make a reel
                </button>
              </div>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

/** Holds the caption card's place while it loads, so the footer doesn't jump. */
function RollLookSpace() {
  return (
    <div aria-hidden className="flex flex-col gap-3 rounded-[18px] bg-black/25 p-4 shadow-[inset_0_0_0_1px_rgba(120,170,255,.16)]">
      <div className="h-10" />
      <div className="aspect-[16/9] w-full rounded-[12px] bg-[radial-gradient(120%_95%_at_50%_0%,#2A3552_0%,#121521_62%,#0B0C12_100%)]" />
    </div>
  );
}

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-0.5 md:gap-2.5">
      <p className="text-[12.5px] text-white/45">{title}</p>
      {children}
    </div>
  );
}

function FooterLink({ onClick, count, children }: { onClick: () => void; count?: number; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="tap text-left text-white/85 transition-colors hover:text-white">
      {children}
      {count !== undefined && <span className="tnum ml-1.5 text-[11.5px] text-white/40">{count}</span>}
    </button>
  );
}

/** The app icon: a phone frame with a play mark, on the action blue. */
function Logo() {
  return (
    <span aria-hidden className="grid size-8 place-items-center rounded-[9px] bg-[linear-gradient(180deg,#1D4DFF,#0A9DFF)] shadow-[inset_0_1px_0_rgba(255,255,255,.5),0_4px_12px_-4px_rgba(10,157,255,.6)]">
      <svg viewBox="0 0 20 20" className="size-[18px]" fill="none">
        <rect x="5" y="2.5" width="10" height="15" rx="2.6" stroke="white" strokeWidth="1.6" />
        <path d="M8.7 7.6v4.8l3.9-2.4-3.9-2.4Z" fill="white" />
      </svg>
    </span>
  );
}
