/**
 * How to use Reelthetic, start to finish: five numbered steps, then the message to send Claude, with
 * the style picked here and copied in one click.
 */
import { motion } from 'framer-motion';
import { Check, Copy, Download, MessageSquareText, Palette, Plug, Upload } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { PLAYABLE_STYLES } from '../../data/styles';
import { cx } from '../../lib/utils';
import { RevealText } from './Reveal';

const STEPS = [
  { icon: Plug, title: 'Connect Claude', text: 'Sign up, then press “How to connect to Claude” on your dashboard. It shows each step on a laptop and a phone.' },
  { icon: Palette, title: 'Pick a style', text: 'Watch the styles above and press Copy on the one you like.' },
  { icon: Upload, title: 'Attach your video', text: 'In a new Claude chat, attach one raw talking-head video of up to 3 minutes and send the message below.' },
  { icon: MessageSquareText, title: 'Say yes to the cost', text: 'Claude tells you how many credits it takes and your balance, and waits for your yes.' },
  { icon: Download, title: 'Get your reel', text: 'Claude sends the finished video in the chat. Changes to it are free for 48 hours.' },
];

function Up({ delay = 0, className, children }: { delay?: number; className?: string; children: ReactNode }) {
  return (
    <motion.li className={className} initial={{ opacity: 0, y: 24 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.8, delay, ease: [0.16, 1, 0.3, 1] }}>
      {children}
    </motion.li>
  );
}

export function HowToUse({ onStart }: { onStart: () => void }) {
  const [styleId, setStyleId] = useState((PLAYABLE_STYLES.find((s) => s.id === 'r1-blue-depth-word') ?? PLAYABLE_STYLES[0]).id);
  const [copied, setCopied] = useState(false);
  const style = PLAYABLE_STYLES.find((s) => s.id === styleId) ?? PLAYABLE_STYLES[0];
  const prompt = style.fromScript ? `Make a video from this script in Reelthetic style ${style.id}` : `Edit this video in Reelthetic style ${style.id}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      const t = document.createElement('textarea');
      t.value = prompt;
      document.body.append(t);
      t.select();
      document.execCommand('copy');
      t.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <section id="start" aria-labelledby="start-title" className="mx-auto max-w-[1440px] scroll-mt-20 px-4 pt-16 md:px-6 md:pt-32">
      <div className="grid gap-6 lg:grid-cols-2 lg:items-end">
        <h2 id="start-title" className="hero-title text-[clamp(34px,4.4vw,64px)] leading-[1.02]">
          <RevealText inView text="How to use it" />
        </h2>
        <p className="max-w-[46ch] text-[15.5px] text-white/60 lg:justify-self-end">
          From a raw clip to a finished reel in five steps. Claude does the editing; you keep the final say.
        </p>
      </div>

      <ol className="mt-8 grid md:mt-12 gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {STEPS.map((s, i) => (
          <Up key={s.title} delay={i * 0.06} className="card-lift relative flex flex-col sm:min-h-[200px] rounded-[22px] p-5">
            <div className="flex items-center justify-between">
              <span className="tnum grid size-8 place-items-center rounded-full bg-[linear-gradient(180deg,#00335B,#0A9DFF)] text-[13px] font-semibold text-white shadow-[inset_0_1px_0_rgba(255,255,255,.45)]">
                {i + 1}
              </span>
              <s.icon size={19} className="text-white/45" aria-hidden />
            </div>
            <h3 className="mt-auto pt-4 text-[18px] sm:pt-6 font-medium tracking-[-0.01em]">{s.title}</h3>
            <p className="mt-1.5 text-[14px] leading-snug text-white/60">{s.text}</p>
          </Up>
        ))}
      </ol>

      <div className="card-lift mt-2 grid gap-5 rounded-[22px] p-5 md:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] lg:items-center">
        <div>
          <p className="text-[13px] text-white/50">Step 3 · the message for Claude</p>
          <p className="mt-1.5 text-[19px] font-medium tracking-[-0.01em]">Pick a style, then copy</p>
          <div role="radiogroup" aria-label="Style for the message" className="mt-3 flex flex-wrap gap-1.5">
            {PLAYABLE_STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={s.id === styleId}
                onClick={() => setStyleId(s.id)}
                className={cx(
                  'tap flex h-8 items-center gap-2 rounded-full pl-1.5 pr-3 md:pl-1 text-[13px] transition-colors',
                  s.id === styleId ? 'bg-white/[.14] text-primary shadow-rim' : 'bg-white/[.045] text-white/65 hover:bg-white/[.08] hover:text-primary',
                )}
              >
                <img src={s.poster!} alt="" className="size-6 rounded-full object-cover" />
                {s.name}
              </button>
            ))}
          </div>
        </div>
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 rounded-[16px] bg-black/40 p-2 pl-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,.08)]">
            <p className="min-w-0 flex-1 break-words font-mono text-[13px] leading-relaxed text-white/85">{prompt}</p>
            <button
              type="button"
              onClick={copy}
              aria-label="Copy the message for Claude"
              className={cx('flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition-colors', copied ? 'bg-emerald-400/20 text-emerald-200' : 'btn-primary')}
            >
              {copied ? <Check size={14} /> : <Copy size={14} />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <p className="text-[13px] leading-relaxed text-white/50">
            {style.fromScript
              ? 'Paste your script under it. This style needs no video.'
              : 'Send it with your video attached. If Claude sends you a link, open it and pick the same video, so it can hear the words.'}
          </p>
        </div>
      </div>

      <div className="mt-6 flex justify-center">
        <button type="button" onClick={onStart} className="btn-primary h-11 px-6 !text-[15px]">
          Start with step 1
        </button>
      </div>
    </section>
  );
}
