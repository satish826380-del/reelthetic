import { motion } from 'framer-motion';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { clamp } from '../lib/utils';
import { useEditor } from '../store/editor';
import { useSession } from '../store/session';

const CARD = 300;
const PAD = 6;

/** Each stop points at the first visible element with that data-tour name. */
const STOPS = [
  { target: 'brief', title: 'Start with the brief', body: 'Choose your clips, a reel to match and a length.' },
  { target: 'make', title: 'Make the cut', body: 'One press builds the whole reel. Undo brings back the last one.' },
  { target: 'ask', title: 'Ask for changes', body: 'Try “Make it faster” or “Bolder captions”.' },
  { target: 'mode', title: 'Take over any time', body: 'Switch modes to edit clips and captions on the timeline.' },
];

const find = (name: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-tour="${name}"]`)].find((el) => el.getClientRects().length > 0);

/** First-run walkthrough of the editor. Replay it from the account menu. */
export function Tour() {
  const running = useSession((s) => s.tour);
  return running ? <Stops /> : null;
}

function Stops() {
  const end = useSession((s) => s.endTour);
  const set = useEditor((s) => s.set);
  const [i, setI] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const next = useRef<HTMLButtonElement>(null);
  const stop = STOPS[i];
  const last = i === STOPS.length - 1;

  useEffect(() => set({ mode: 'auto', playing: false }), [set]);

  useLayoutEffect(() => {
    const measure = () => setRect(find(stop.target)?.getBoundingClientRect() ?? null);
    measure();
    const settle = setTimeout(measure, 300);
    window.addEventListener('resize', measure);
    return () => {
      clearTimeout(settle);
      window.removeEventListener('resize', measure);
    };
  }, [stop.target]);

  useEffect(() => next.current?.focus(), [i]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && end();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [end]);

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const width = Math.min(CARD, vw - 24);
  // Beside tall panels, otherwise above or below; centred when there is nothing to point at.
  let card: { left: number; top?: number; bottom?: number } = { left: (vw - width) / 2, top: vh / 2 - 90 };
  if (rect) {
    const left = clamp(rect.left + rect.width / 2 - width / 2, 12, vw - width - 12);
    if (rect.height > vh * 0.5)
      card = { top: clamp(rect.top + 24, 12, vh - 220), left: rect.right + width + 24 < vw ? rect.right + 18 : rect.left - width - 18 };
    else if (rect.top > vh / 2) card = { left, bottom: vh - rect.top + 18 };
    else card = { left, top: rect.bottom + 18 };
  }

  return (
    <div data-tour-open className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label={stop.title}>
      {rect ? (
        <motion.div
          aria-hidden
          initial={false}
          animate={{ left: rect.left - PAD, top: rect.top - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2 }}
          transition={{ type: 'spring', stiffness: 320, damping: 34 }}
          className="absolute rounded-[30px] border border-white/70 shadow-[0_0_0_9999px_rgba(0,0,0,.72)]"
        />
      ) : (
        <div aria-hidden className="absolute inset-0 bg-black/70" />
      )}
      <motion.div key={i} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} style={{ ...card, width }} className="glass-strong !absolute rounded-[22px] p-5">
        <div aria-live="polite">
          <h2 className="text-[16px] font-semibold tracking-heading">{stop.title}</h2>
          <p className="mt-1.5 text-body text-secondary">{stop.body}</p>
        </div>
        <div className="mt-5 flex items-center justify-between">
          <span className="tnum text-ui text-secondary">{i + 1} of {STOPS.length}</span>
          <div className="flex gap-1.5">
            {!last && <button type="button" className="btn-ghost" onClick={end}>Skip</button>}
            <button ref={next} type="button" className="btn-primary" onClick={() => (last ? end() : setI(i + 1))}>{last ? 'Start editing' : 'Next'}</button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
