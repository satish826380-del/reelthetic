import Link from 'next/link';
import { motion, useMotionValueEvent, useScroll } from 'framer-motion';
import { Dices } from 'lucide-react';
import { useRef, useState } from 'react';
import { Wordmark } from '../components/Wordmark';
import { CAPTION_PRESETS } from '../lib/captions';
import { MOTION_STYLES } from '../lib/motionStyles';
import { features } from '../lib/features';
import { go, href } from '../lib/router';
import { cx } from '../lib/utils';
import { useSession } from '../store/session';
import { Hero, type Jump } from './home/Hero';
import { HowToUse } from './home/HowToUse';
import { Library, type Shelf } from './home/Library';
import { RevealText } from './home/Reveal';
import { Bento, Faq, Loop, LookPlayer, Looks, Steps } from './home/Showcase';
import { CaptionSample } from '../components/CaptionText';
import { SAMPLES } from '../components/CaptionStyles';
import { PLAYABLE_STYLES } from '../data/styles';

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
  const [shelf, setShelf] = useState<Shelf>('styles');
  const start = () => go(user ? 'app' : 'signup');
  const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  const to = (id: string) => () => scrollTo(id);
  const jump = (target: Jump) => {
    if (target === 'fine-tune') return scrollTo('features');
    setShelf(target);
    scrollTo('library');
  };
  const { scrollY } = useScroll({ container: page });
  const [scrolled, setScrolled] = useState(false);
  const [active, setActive] = useState('');
  useMotionValueEvent(scrollY, 'change', (y) => {
    setScrolled(y > 12);
    const passed = NAV.filter((n) => (document.getElementById(n.id)?.getBoundingClientRect().top ?? 1e9) < 140);
    setActive(passed.length ? passed[passed.length - 1].id : '');
  });

  const navLink = 'flex h-8 items-center rounded-full px-3.5 text-[14px] text-white/70 transition-colors hover:text-primary';

  return (
    <div ref={page} className="relative h-[100dvh] overflow-y-auto overflow-x-clip bg-bg">
      <header className={cx('sticky top-0 z-40 transition-[background-color,backdrop-filter] duration-300', scrolled && 'bg-bg/80 backdrop-blur-xl')}>
        <nav aria-label="Main" className="mx-auto grid h-16 max-w-[1440px] grid-cols-[1fr_auto] items-center gap-3 px-4 md:grid-cols-[1fr_auto_1fr] md:px-6">
          <Link href={href('home')} rel="home" className="flex items-center gap-2.5 justify-self-start rounded-md text-[23px]">
            <Logo />
            <Wordmark />
          </Link>
          <div className="hidden items-center gap-0.5 rounded-full bg-[linear-gradient(180deg,#040404,#171717)] p-1 shadow-[inset_0_8px_10px_rgba(255,255,255,.08),0_0_0_1px_rgba(255,255,255,.09)] md:flex">
            {NAV.map((n) => (
              <button key={n.id} type="button" onClick={to(n.id)} aria-current={active === n.id ? 'location' : undefined} className={cx(navLink, 'relative', active === n.id && '!text-primary')}>
                {active === n.id && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-full bg-[linear-gradient(180deg,#262628,#38383B)] shadow-[inset_0_1px_0_rgba(255,255,255,.2)]" transition={{ type: 'spring', stiffness: 420, damping: 36 }} />}
                <span className="relative">{n.label}</span>
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5 justify-self-end">
            {user ? (
              <Link href={href('app')} className="btn-primary h-9 px-4 !text-[14px]">{features.dashboard ? 'Dashboard' : 'Open editor'}</Link>
            ) : (
              <>
                <Link href={href('signin')} className="btn-ghost h-9 px-3 !text-[14px]">Sign in</Link>
                <Link href={href('signup')} className="btn-primary h-9 px-4 !text-[14px]">Sign up free</Link>
              </>
            )}
          </div>
        </nav>
      </header>

      <main>
        <Hero onStart={start} onJump={jump} second={user ? { label: 'How to use', onClick: to('start') } : { label: 'Sign up', onClick: () => go('signup') }} />
        <Library shelf={shelf} onShelf={setShelf} onStart={start} />
        <HowToUse onStart={start} />
        <Steps />
        <Bento onStart={start} />
        <Loop />
        <LookPlayer />
        <Looks />
        <Faq />
        <section aria-labelledby="end-title" className="flex flex-col items-center gap-7 overflow-hidden px-5 pt-24 text-center md:pt-32">
          <h2 id="end-title" className="serif-title max-w-[16ch] text-[clamp(38px,5vw,72px)] leading-[1.02]">
            <RevealText inView text="Your next reel is one take away" />
          </h2>
          <p className="max-w-[44ch] text-[15.5px] text-white/60">Upload a raw clip, pick a style and let Claude cut it. You keep the final say.</p>
          <button type="button" onClick={start} className="btn-primary h-12 px-7 !text-[15.5px]">
            Make a reel
          </button>
        </section>
      </main>

      <footer className="px-2 pb-2 pt-10 md:px-4 md:pb-4">
        <div className="grid gap-2 rounded-[28px] bg-[linear-gradient(180deg,rgba(40,108,255,.28)_0%,rgba(6,20,42,.62)_100%)] p-2 shadow-[inset_0_0_0_1px_rgba(90,160,255,.28),inset_0_1px_0_rgba(160,200,255,.3)] md:rounded-[32px] lg:grid-cols-[minmax(0,5fr)_minmax(0,8fr)]">
          <div className="relative flex min-h-[340px] flex-col overflow-hidden rounded-[22px] bg-[linear-gradient(180deg,#F1F3FF_0%,#DCE2FF_55%,#BCC8FF_100%)] p-5 text-ink md:rounded-[26px]">
            <Wordmark className="text-[22px]" />
            <div aria-hidden className="relative mt-auto">
              <p className="font-serif text-[clamp(60px,7.4vw,104px)] leading-[0.85] tracking-[-0.05em] text-ink/90 [text-shadow:0_18px_30px_rgba(40,60,140,.25)]">reelthetic</p>
              <div className="mt-[-0.6em] flex justify-between px-1">
                {[...PLAYABLE_STYLES, ...PLAYABLE_STYLES.slice(0, 2)].map(({ id, poster }, i) => (
                  <img key={`${id}-${i}`} src={poster!} alt="" className="size-[clamp(36px,4.4vw,52px)] rounded-full object-cover shadow-[0_10px_18px_-6px_rgba(20,30,80,.55)] ring-2 ring-white/80" style={{ transform: `translateY(${i % 2 ? 6 : -4}px)` }} />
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
                <FooterLink onClick={() => jump('styles')} count={PLAYABLE_STYLES.length}>Styles</FooterLink>
                <FooterLink onClick={() => jump('motion')} count={Object.keys(MOTION_STYLES).length}>Motion templates</FooterLink>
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
                  <Link href={href('app')} className="text-white/85 hover:text-white">{features.dashboard ? 'Dashboard' : 'Open editor'}</Link>
                ) : (
                  <>
                    <Link href={href('signin')} className="text-white/85 hover:text-white">Sign in</Link>
                    <Link href={href('signup')} className="text-white/85 hover:text-white">Sign up</Link>
                  </>
                )}
              </FooterCol>
            </nav>
            <div className="mt-auto grid gap-2 sm:grid-cols-2">
              <RollLook onOpen={() => jump('styles')} />
              <div className="flex flex-col rounded-[18px] bg-black/25 p-4 shadow-[inset_0_0_0_1px_rgba(120,170,255,.16)]">
                <p className="text-[14px] font-medium">This is a preview version</p>
                <p className="mt-1 text-[13px] leading-relaxed text-white/60">Any email signs you in on this browser, and your password isn’t saved or sent.</p>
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

function FooterCol({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-2.5">
      <p className="text-[12.5px] text-white/45">{title}</p>
      {children}
    </div>
  );
}

function FooterLink({ onClick, count, children }: { onClick: () => void; count?: number; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="text-left text-white/85 transition-colors hover:text-white">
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

/** Rolls a random caption look and plays it. */
function RollLook({ onOpen }: { onOpen: () => void }) {
  const [i, setI] = useState(4);
  const [spin, setSpin] = useState(0);
  const look = CAPTION_PRESETS[i];
  const roll = () => {
    let n = i;
    while (n === i) n = Math.floor(Math.random() * CAPTION_PRESETS.length);
    setI(n);
    setSpin((s) => s + 1);
  };
  return (
    <div className="flex flex-col gap-3 rounded-[18px] bg-black/25 p-4 shadow-[inset_0_0_0_1px_rgba(120,170,255,.16)]">
      <div className="flex items-center gap-3">
        <motion.button
          type="button"
          onClick={roll}
          aria-label="Roll a random caption look"
          animate={{ rotate: spin * 180 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          className="grid size-10 shrink-0 place-items-center rounded-[11px] bg-[linear-gradient(180deg,#1D4DFF,#0A9DFF)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,.5)]"
        >
          <Dices size={18} />
        </motion.button>
        <div className="min-w-0">
          <p className="text-[14px] font-medium">Roll a caption look</p>
          <p aria-live="polite" className="truncate text-[12.5px] text-white/55">
            <button type="button" onClick={onOpen} className="hover:text-primary hover:underline">
              {look.name}
            </button>{' '}
            · {look.group}
          </p>
        </div>
      </div>
      <div className="overflow-hidden rounded-[12px] bg-[radial-gradient(120%_95%_at_50%_0%,#2A3552_0%,#121521_62%,#0B0C12_100%)]">
        <CaptionSample key={look.id} text={SAMPLES[look.id]} style={look.id} playing />
      </div>
    </div>
  );
}
