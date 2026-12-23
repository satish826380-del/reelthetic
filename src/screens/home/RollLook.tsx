// The faces the caption looks draw with. Imported here, not in the layout, so they load with this card.
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/inter/wght-italic.css';
import '@fontsource-variable/montserrat/wght.css';
import '@fontsource-variable/nunito/wght.css';
import '@fontsource-variable/playfair-display/wght-italic.css';
import '@fontsource/anton';
import '@fontsource/archivo-black';
import '@fontsource/bebas-neue';
import '@fontsource/dm-serif-display';
import '@fontsource/instrument-serif/400-italic.css';
import '@fontsource/mukta/600.css';
import '@fontsource/mukta/800.css';
import '@fontsource/poppins/700.css';
import '@fontsource/poppins/800.css';
import '@fontsource/poppins/800-italic.css';
import '@fontsource/poppins/900.css';
import '@fontsource/poppins/900-italic.css';
import '@fontsource/tiro-devanagari-hindi';
import '@fontsource/yellowtail';
import { motion } from 'framer-motion';
import { Dices } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLoopTime } from '../../hooks/useLoopTime';
import { CAPTION_PRESETS, drawSample, loadCaptionFonts, tokens } from '../../lib/captions';
import { TREND_SAMPLES } from '../../lib/trendCaptions';
import type { CaptionStyle } from '../../types';

/** What each look says, picked so it reads at a glance. */
const SAMPLES: Partial<Record<CaptionStyle, string>> = {
  ...TREND_SAMPLES,
  sandwich: 'this skill makes *premium* talking head videos',
  'sandwich-ice': 'this skill makes *premium* talking head videos',
  'sandwich-midnight': 'this skill makes *premium* talking head videos',
  hook: 'I put these 2 *luxury* properties',
  punch: 'I can *assure* you,',
  oneword: 'here’s the thing nobody tells you',
  subtitle: 'we cut their costs in half',
  keyword: 'and I built *Win Payment* for',
  pill: 'why is bipolar disorder',
  name: 'my name is Maya Chen',
  broll: 'look at this *skyline*',
};

/** Rolls a random caption look and plays it. */
export default function RollLook({ onOpen }: { onOpen: () => void }) {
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
        <Sample key={look.id} text={SAMPLES[look.id] ?? look.name} style={look.id} />
      </div>
    </div>
  );
}

const W = 320;
const H = 180;

/** One caption look, playing on a loop. */
function Sample({ text, style }: { text: string; style: CaptionStyle }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const t = useLoopTime(true);
  useEffect(() => {
    let live = true;
    void loadCaptionFonts().then(() => live && setReady(true));
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    c.clearRect(0, 0, W, H);
    const all = tokens(text);
    const step = 0.42;
    const duration = all.length * step + 0.6;
    const words = all.map((w, i) => ({ text: w, start: i * step, end: (i + 1) * step }));
    drawSample(c, { text, words, duration, captionStyle: style }, t % duration, W, H);
  }, [text, style, t, ready]);
  return <canvas ref={ref} width={W} height={H} aria-hidden className="block aspect-[16/9] w-full" />;
}
