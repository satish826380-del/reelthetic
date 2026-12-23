/**
 * The home page's story, top to bottom: what an edit does, what you get, the loop, a look player, the
 * styles and questions. Every clip shown is a real style edit from public/styles.
 */
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { AudioLines, Check, MessageSquareText, Minus, Plus, Scissors, Sparkles, Type, UserRound, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { PLAYABLE_STYLES, STYLE_CARDS, type StyleCard } from '../../data/styles';
import { cx } from '../../lib/utils';
import { RevealText } from './Reveal';

/** Fades up the first time it scrolls into view; `as="li"` for list items. */
function Up({ as = 'div', delay = 0, className, children }: { as?: 'div' | 'li'; delay?: number; className?: string; children: ReactNode }) {
  const M = as === 'li' ? motion.li : motion.div;
  return (
    <M className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </M>
  );
}

/** A muted looping clip that only plays while it is on screen. */
function Clip({ src, poster, className }: { src: string; poster?: string | null; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const still = useReducedMotion();
  useEffect(() => {
    const v = ref.current;
    if (!v || still) return;
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? v.play().catch(() => {}) : v.pause()), { threshold: 0.2 });
    io.observe(v);
    return () => io.disconnect();
  }, [still, src]);
  return <video ref={ref} key={src} src={src} poster={poster ?? undefined} muted playsInline loop preload="none" className={cx('size-full object-cover', className)} />;
}

/** A phone-shaped frame around a clip. */
function Phone({ style, className }: { style: StyleCard; className?: string }) {
  return (
    <div className={cx('relative aspect-[9/16] overflow-hidden rounded-[28px] bg-black p-1.5 shadow-[0_40px_80px_-30px_rgba(0,0,0,.9),inset_0_0_0_1px_rgba(255,255,255,.12)]', className)}>
      <div className="size-full overflow-hidden rounded-[22px]">{style.video && <Clip src={style.video} poster={style.poster} />}</div>
    </div>
  );
}

function Kicker({ n, children }: { n: string; children: ReactNode }) {
  return (
    <p className="flex items-center gap-2.5 text-[13px] text-white/55">
      <span className="tnum text-primary">{n}</span>
      <span aria-hidden className="h-px w-6 bg-white/25" />
      {children}
    </p>
  );
}

function Heading({ id, children, className }: { id?: string; children: string; className?: string }) {
  return (
    <h2 id={id} className={cx('hero-title text-[clamp(34px,4.4vw,64px)] leading-[1.02]', className)}>
      <RevealText inView text={children} />
    </h2>
  );
}

const STEPS = [
  { icon: Scissors, title: 'Cut', text: 'Pauses and dead air go; the best take keeps moving.' },
  { icon: Type, title: 'Captions', text: 'Words from your own speech, timed and kept off your face.' },
  { icon: Sparkles, title: 'Motion', text: 'Depth words, cards and transitions from the style you chose.' },
  { icon: AudioLines, title: 'Sound', text: 'Effects land on their peak; the mix is set to −14 LUFS.' },
  { icon: UserRound, title: 'You', text: 'Ask Claude for changes in the same chat; they are free for 48 hours.' },
];

/** "Raw take in, finished reel out": the five things an edit does. */
export function Steps() {
  return (
    <section aria-labelledby="steps-title" className="mx-auto max-w-[1440px] px-4 pt-16 md:px-6 md:pt-32">
      <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:items-end">
        <Heading id="steps-title">Raw take in. Finished reel out.</Heading>
        <Up className="max-w-[46ch] text-[15.5px] text-white/60 lg:justify-self-end">
          Attach one unedited clip in Claude and name a style. Claude cuts, captions and mixes it, then sends the finished video back in the chat.
        </Up>
      </div>
      <ol className="mt-8 grid md:mt-12 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {STEPS.map((s, i) => (
          <Up as="li" key={s.title} delay={i * 0.06} className="card-lift flex flex-col sm:min-h-[190px] rounded-[22px] p-5">
              <div className="flex items-center justify-between">
                <s.icon size={20} className="text-primary" aria-hidden />
                <span className="tnum text-[13px] text-white/35">0{i + 1}</span>
              </div>
              <h3 className="mt-auto pt-4 text-[19px] font-medium">{s.title}</h3>
              <p className="mt-1.5 text-[14px] leading-snug text-white/60">{s.text}</p>
            </Up>
        ))}
      </ol>
    </section>
  );
}

/** Four numbered feature cards in a bento grid. */
export function Bento({ onStart }: { onStart: () => void }) {
  const [a, b, c, d] = PLAYABLE_STYLES;
  return (
    <section id="features" aria-label="What you get" className="mx-auto grid max-w-[1440px] scroll-mt-20 grid-cols-1 gap-2 px-4 pt-16 md:px-6 md:pt-32 lg:grid-cols-2">
      <Up className="card-lift relative flex flex-col overflow-hidden rounded-[28px] p-5 sm:min-h-[560px] sm:p-7 md:p-9">
        <Kicker n="01">Styles</Kicker>
        <h3 className="hero-title mt-4 text-[clamp(32px,3.4vw,50px)] leading-[1.02]">
          One take.
          <br />
          <span className="text-primary">Any of {STYLE_CARDS.length} styles.</span>
        </h3>
        <p className="mt-4 max-w-[40ch] text-[15px] text-white/60">Pick a style per video. Its pace, captions, grade and sound come with it.</p>
        <div className="mt-auto flex justify-center gap-3 pt-8">
          <Phone style={a} className="w-[30%] translate-y-6 -rotate-3" />
          <Phone style={b} className="w-[34%]" />
          <Phone style={c} className="w-[30%] translate-y-6 rotate-3" />
        </div>
      </Up>
      <div className="grid grid-cols-1 gap-2">
        <Up delay={0.08} className="relative overflow-hidden rounded-[28px] bg-[linear-gradient(180deg,#F1F3FF_0%,#DCE2FF_55%,#BCC8FF_100%)] p-5 text-ink sm:p-7 md:p-9">
          <p className="flex items-center gap-2.5 text-[13px] text-ink/55">
            <span className="tnum text-[#1D4DFF]">02</span>
            <span aria-hidden className="h-px w-6 bg-ink/25" />
            Claude connector
          </p>
          <h3 className="hero-title mt-4 text-[clamp(30px,3vw,44px)] leading-[1.04]">Ask Claude. Get an edit.</h3>
          <p className="mt-3 max-w-[44ch] text-[15px] text-ink/60">Connect your account to Claude once, then attach a video and say which style.</p>
          <div className="mt-6 rounded-[18px] bg-white/70 p-4 shadow-[0_20px_40px_-24px_rgba(20,30,80,.5)]">
            <p className="flex items-center gap-2 text-[13px] text-ink/50">
              <MessageSquareText size={15} aria-hidden /> You
            </p>
            <p className="mt-1 text-[16px]">Edit this video in the {a.name} style.</p>
            <p className="mt-3 flex items-center gap-2 text-[13px] text-ink/50">
              <Wand2 size={15} aria-hidden /> Claude
            </p>
            <p className="mt-1 text-[15px] text-ink/75">Your reel is ready. Tell me what to change; changes to this video are free for 48 hours.</p>
          </div>
        </Up>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Up delay={0.12} className="card-lift flex flex-col rounded-[28px] p-5 sm:min-h-[260px] sm:p-7">
            <Kicker n="03">Your edit</Kicker>
            <h3 className="mt-4 text-[24px] font-medium leading-tight">Every cut stays yours.</h3>
            <p className="mt-2 text-[14.5px] text-white/60">Ask in the same chat to move a caption, drop a shot or swap a sound. Changes are free for 48 hours.</p>
            <div className="mt-auto flex items-center gap-1.5 pt-6" aria-hidden>
              {[38, 22, 54, 30, 46, 18, 40].map((w, i) => (
                <span key={i} className={cx('h-7 rounded-md', i % 3 === 1 ? 'bg-primary/70' : 'bg-white/15')} style={{ width: `${w}px` }} />
              ))}
            </div>
          </Up>
          <Up delay={0.16} className="relative flex flex-col overflow-hidden rounded-[28px] bg-[linear-gradient(160deg,#1D4DFF,#0A9DFF)] p-5 sm:min-h-[260px] sm:p-7">
            <Kicker n="04">Checked</Kicker>
            <p className="tnum mt-3 text-[64px] font-light leading-none tracking-[-0.04em]">−14</p>
            <p className="text-[14px] text-white/80">LUFS on every render, with a report</p>
            <ul className="mt-auto space-y-1 pt-5 text-[13.5px]">
              {['1080×1920 · 30 fps · H.264', 'True peak under −1 dBTP', 'Pace and grade against the style'].map((t) => (
                <li key={t} className="flex items-center gap-2">
                  <Check size={14} aria-hidden /> {t}
                </li>
              ))}
            </ul>
          </Up>
        </div>
      </div>
      {d && (
        <Up delay={0.1} className="card-lift flex flex-col items-center gap-6 rounded-[28px] p-5 sm:flex-row sm:p-7 md:p-9 lg:col-span-2">
          <Phone style={d} className="w-[150px] shrink-0" />
          <div>
            <Kicker n="05">Start now</Kicker>
            <h3 className="hero-title mt-4 text-[clamp(28px,3vw,44px)] leading-[1.04]">Your clip, in a style you already love.</h3>
            <button type="button" onClick={onStart} className="btn-primary mt-6 h-12 px-7 !text-[16px]">
              Make a reel
            </button>
          </div>
        </Up>
      )}
    </section>
  );
}

const LOOP = [
  { title: 'Attach a take', text: 'Add a raw talking-head clip to a Claude chat. It is transcribed word by word.' },
  { title: 'Claude edits it', text: 'Name a style. Claude cuts the clip, adds captions and sound, and checks the result.' },
  { title: 'Ask for changes', text: 'Say what to change in the same chat, then download the final MP4.' },
];

/** The three-step loop. */
export function Loop() {
  return (
    <section id="how" aria-labelledby="loop-title" className="mx-auto max-w-[1440px] scroll-mt-20 px-4 pt-16 md:px-6 md:pt-32">
      <p className="text-[13px] text-white/55">A simple loop</p>
      <Heading id="loop-title" className="mt-3 max-w-[18ch]">Upload it. Style it. Make it yours.</Heading>
      <ol className="mt-8 grid md:mt-12 gap-2 md:grid-cols-3">
        {LOOP.map((s, i) => (
          <Up as="li" key={s.title} delay={i * 0.08} className="card-lift rounded-[24px] p-6">
              <span className="tnum grid size-10 place-items-center rounded-full bg-primary/15 text-[15px] text-primary">{i + 1}</span>
              <h3 className="mt-5 text-[21px] md:mt-8 font-medium">{s.title}</h3>
              <p className="mt-2 text-[14.5px] text-white/60">{s.text}</p>
            </Up>
        ))}
      </ol>
    </section>
  );
}

/** A big player with a picker of looks. */
export function LookPlayer() {
  const [id, setId] = useState(PLAYABLE_STYLES[0].id);
  const style = PLAYABLE_STYLES.find((s) => s.id === id)!;
  return (
    <section id="looks" aria-labelledby="player-title" className="mx-auto max-w-[1440px] scroll-mt-20 px-4 pt-16 md:px-6 md:pt-32">
      <div className="card-lift grid grid-cols-1 gap-8 overflow-hidden rounded-[32px] p-5 sm:p-6 md:p-10 lg:grid-cols-[1fr_auto]">
        <div className="flex flex-col">
          <Kicker n="06">Watch a style</Kicker>
          <Heading id="player-title" className="mt-4 max-w-[14ch]">Pick a look and watch it play.</Heading>
          <div role="radiogroup" aria-label="Style" className="mt-8 flex flex-wrap gap-2">
            {PLAYABLE_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={s.id === id}
                onClick={() => setId(s.id)}
                className={cx('h-10 rounded-full px-4 text-[14px] transition-colors', s.id === id ? 'bg-primary text-bg' : 'bg-white/[.06] text-white/75 hover:bg-white/[.1]')}
              >
                {s.name}
              </button>
            ))}
          </div>
          <AnimatePresence mode="wait">
            <motion.div key={id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }} className="mt-auto pt-6 lg:pt-10">
              <p className="text-[13px] uppercase tracking-[.12em] text-primary">{style.tag}</p>
              <p className="mt-2 max-w-[44ch] text-[17px] leading-snug text-white/80">{style.blurb}</p>
            </motion.div>
          </AnimatePresence>
        </div>
        <Phone style={style} className="mx-auto w-full max-w-[280px] sm:max-w-[320px] lg:w-[320px]" />
      </div>
    </section>
  );
}

/** Every style as a card. */
export function Looks() {
  return (
    <section id="styles" aria-labelledby="styles-title" className="mx-auto max-w-[1440px] scroll-mt-20 px-4 pt-16 md:px-6 md:pt-32">
      <Kicker n="07">Styles</Kicker>
      <Heading id="styles-title" className="mt-4">A look for every story.</Heading>
      <ul className="mt-8 grid md:mt-12 grid-cols-2 gap-2 md:grid-cols-3 lg:grid-cols-5">
        {STYLE_CARDS.map((s, i) => (
          <Up as="li" key={s.id} delay={i * 0.05} className="card-lift flex flex-col overflow-hidden rounded-[24px]">
              <div className="relative aspect-[9/14] overflow-hidden bg-black">
                {s.video ? (
                  <Clip src={s.video} poster={s.poster} />
                ) : (
                  <div className="grid size-full place-items-center bg-[radial-gradient(90%_70%_at_50%_30%,#1D4DFF55,#0B0C12)] p-4 text-center">
                    <span className="text-[13px] text-white/60">Example edit coming soon</span>
                  </div>
                )}
              </div>
              <div className="p-4">
                <h3 className="text-[16px] font-medium">{s.name}</h3>
                <p className="mt-0.5 text-[12.5px] text-primary">{s.tag}</p>
                <p className="mt-2 text-[13.5px] leading-snug text-white/60">{s.blurb}</p>
              </div>
            </Up>
        ))}
      </ul>
    </section>
  );
}

const FAQ = [
  { q: 'What do I upload?', a: 'One raw talking-head clip of up to 3 minutes, attached in your Claude chat. Its words are transcribed (English, Hindi or Hinglish) and the silences are found.' },
  { q: 'How does Claude edit it?', a: 'You connect Reelthetic to Claude as a custom connector and sign in. Claude gets the words and pauses and the style you picked, edits the video and sends the finished reel back in the chat.' },
  { q: 'Does Claude change what I said?', a: 'No. Captions only use words from your transcript, and speech is never invented or reordered.' },
  { q: 'Can I change the edit afterwards?', a: 'Yes. Ask Claude in the same chat. Changes to the same video are free for 48 hours.' },
  { q: 'What comes out?', a: 'A 1080×1920 MP4 at 30 fps, mixed to −14 LUFS.' },
];

export function Faq() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" aria-labelledby="faq-title" className="mx-auto grid max-w-[1440px] scroll-mt-20 gap-8 px-4 pt-16 md:px-6 md:pt-32 lg:grid-cols-[1fr_1.4fr]">
      <Heading id="faq-title">Questions</Heading>
      <ul className="divide-y divide-white/10 border-y border-white/10">
        {FAQ.map((f, i) => (
          <li key={f.q}>
            <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} className="flex w-full items-center justify-between gap-4 py-5 text-left text-[17px]">
              {f.q}
              {open === i ? <Minus size={18} className="shrink-0 text-primary" aria-hidden /> : <Plus size={18} className="shrink-0 text-white/50" aria-hidden />}
            </button>
            <AnimatePresence initial={false}>
              {open === i && (
                <motion.p initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden pb-5 text-[15px] leading-relaxed text-white/60">
                  {f.a}
                </motion.p>
              )}
            </AnimatePresence>
          </li>
        ))}
      </ul>
    </section>
  );
}

