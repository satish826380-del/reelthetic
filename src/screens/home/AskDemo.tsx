import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowUp, Check, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ReelScreen } from '../../components/ReelScreen';
import { clips as sampleClips, media, tracks } from '../../data/mock';
import { totalDuration } from '../../lib/clips';
import { runRequest } from '../../lib/commands';
import { cx } from '../../lib/utils';
import type { Clip } from '../../types';
import { useClock, useInView } from './useClock';

const TRIES = ['Make it faster', 'Bolder captions', 'Glass pill captions', 'More zooms', 'Shuffle the shots'];
const context = { music: media.filter((m) => m.kind === 'audio'), sfx: media.filter((m) => m.kind === 'fx') };

type Turn = { id: number; ask: string; reply?: string; changed?: boolean };
/** What the editor is doing with the latest request. */
type State = 'idle' | 'reading' | 'editing';

const STATE_TEXT: Record<Exclude<State, 'idle'>, string> = {
  reading: 'Reading the request',
  editing: 'Changing the edit',
};

/** The editor's own request handler, run on the sample reel right here on the page. */
export function AskDemo() {
  const root = useRef<HTMLElement>(null);
  const log = useRef<HTMLOListElement>(null);
  const inView = useInView(root, 0.3);
  const still = useReducedMotion();
  const [clips, setClips] = useState<Clip[]>(sampleClips);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [state, setState] = useState<State>('idle');
  const [text, setText] = useState('');
  const length = totalDuration(clips);
  const [time] = useClock(inView && !still, length, 6.8);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight, behavior: still ? 'auto' : 'smooth' });
  }, [turns, state, still]);

  const send = (ask: string) => {
    if (state !== 'idle' || !ask.trim()) return;
    const id = Date.now();
    setTurns((t) => [...t, { id, ask }]);
    const finish = () => {
      const result = runRequest(ask, clips, context);
      if (result.clips) setClips(result.clips);
      setTurns((t) => t.map((x) => (x.id === id ? { ...x, reply: result.reply, changed: !!result.clips } : x)));
      setState('idle');
    };
    // Reduced motion goes straight to the result.
    if (still) return finish();
    setState('reading');
    timers.current.push(window.setTimeout(() => setState('editing'), 550), window.setTimeout(finish, 1250));
  };

  const reset = () => {
    timers.current.forEach(clearTimeout);
    setClips(sampleClips);
    setTurns([]);
    setState('idle');
  };

  return (
    <section ref={root} id="ask" aria-labelledby="ask-title" className="scroll-mt-12 mx-auto max-w-[1440px] px-3 pt-24 md:px-6 md:pt-32">
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <h2 id="ask-title" className="serif-title text-[clamp(34px,3.6vw,48px)] leading-[1.05]">
            Ask for changes in plain words
          </h2>
          <p className="mt-5 max-w-[42ch] text-[clamp(15px,1.2vw,17.5px)] leading-[1.5] text-white/60">
            Try it on the sample reel. This runs the same request handler as the editor. It changes pace, length, captions, zooms, music, the opening and shot order.
          </p>

          <div className="mt-8 overflow-hidden card-lift rounded-[22px]">
            <ol ref={log} aria-live="polite" className="h-[236px] space-y-3 overflow-y-auto p-4">
              {!turns.length && <li className="text-[14px] text-white/60">Pick a request below, or type your own.</li>}
              {turns.map((t, i) => (
                <li key={t.id} className="space-y-2">
                  <p className="ml-auto w-fit max-w-[85%] rounded-[14px] rounded-br-[4px] bg-accent px-3 py-2 text-[14px] text-white">{t.ask}</p>
                  {t.reply ? (
                    <motion.p initial={still ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex w-fit max-w-[90%] items-start gap-2 rounded-[14px] rounded-bl-[4px] bg-white/[.07] px-3 py-2 text-[14px]">
                      {t.changed && <Check size={15} aria-hidden className="mt-0.5 shrink-0 text-[#34C27F]" />}
                      {t.reply}
                    </motion.p>
                  ) : (
                    i === turns.length - 1 && state !== 'idle' && <Working state={state} />
                  )}
                </li>
              ))}
            </ol>
            <div className="border-t border-white/[.08] p-3">
              <div className="no-scrollbar -mx-3 flex gap-1.5 overflow-x-auto px-3 pb-3">
                {TRIES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={state !== 'idle'}
                    onClick={() => send(s)}
                    className="shrink-0 rounded-full bg-white/[.05] px-3 py-1.5 text-[13.5px] font-medium text-primary shadow-rim transition-[background-color,transform] hover:bg-white/[.1] active:scale-[0.97] disabled:opacity-40"
                  >
                    {s}
                  </button>
                ))}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  send(text.trim());
                  setText('');
                }}
                className="flex items-center gap-2"
              >
                <input
                  aria-label="Describe a change to the sample reel"
                  placeholder="Describe a change, like “make it 12 seconds”"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  className="field h-11 flex-1 !rounded-full !px-4 !text-[15px]"
                />
                <button type="submit" aria-label="Send" disabled={!text.trim() || state !== 'idle'} className="grid size-11 shrink-0 place-items-center rounded-full bg-accent text-white transition-[opacity,transform] active:scale-95 disabled:opacity-35">
                  <ArrowUp size={18} aria-hidden />
                </button>
                <button type="button" onClick={reset} aria-label="Reset the sample reel" title="Reset" className="grid size-11 shrink-0 place-items-center rounded-full border border-white/10 text-white/60 transition-colors hover:bg-white/[.08] hover:text-primary">
                  <RotateCcw size={16} aria-hidden />
                </button>
              </form>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 lg:col-start-7">
          <div className="relative mx-auto aspect-[9/16] w-full max-w-[min(330px,78vw)] overflow-hidden rounded-[28px] bg-black shadow-[0_40px_80px_-40px_rgba(23,20,15,.7)] [container-type:size]">
            <ReelScreen clips={clips} tracks={tracks} time={time % length} w={360} h={640} />
            <AnimatePresence>
              {state !== 'idle' && (
                <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 bg-black/35 backdrop-blur-[2px]" />
              )}
            </AnimatePresence>
            <span className="absolute left-3 top-3 rounded-full bg-black/55 px-2.5 py-1 text-[12px] font-medium text-white backdrop-blur-sm">Sample reel</span>
          </div>
          <Strip clips={clips} time={time % length} />
        </div>
      </div>
    </section>
  );
}

/** The agent's state: a moving line of dots and what it's doing. */
function Working({ state }: { state: Exclude<State, 'idle'> }) {
  return (
    <div role="status" className="flex w-fit items-center gap-2.5 rounded-[14px] bg-white/[.07] px-3 py-2 text-[14px] text-white/60">
      <span aria-hidden className="flex gap-1">
        {[0, 1, 2].map((i) => (
          <motion.span key={i} className="size-1.5 rounded-full bg-accent" animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15 }} />
        ))}
      </span>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span key={state} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.15 }}>
          {STATE_TEXT[state]}
        </motion.span>
      </AnimatePresence>
    </div>
  );
}

/** The shots under the reel, so a change in pace or order is visible at a glance. */
function Strip({ clips, time }: { clips: Clip[]; time: number }) {
  const shots = clips.filter((c) => c.track === 'video');
  const length = totalDuration(clips);
  return (
    <div aria-hidden className="relative mx-auto mt-5 flex h-9 w-full max-w-[min(330px,78vw)] gap-[3px]">
      {shots.map((c) => (
        <motion.span layout key={c.id} transition={{ type: 'spring', stiffness: 300, damping: 30 }} style={{ flexGrow: c.duration }} className={cx('block rounded-[5px] border border-white/[.08] bg-white/[.07]', c.keyframes.length > 0 && 'border-accent/50 bg-accent/10')} />
      ))}
      <span className="absolute -inset-y-1 w-[2px] rounded-full bg-accent" style={{ left: `${(time / length) * 100}%` }} />
    </div>
  );
}
