import type { CaptionStyle, Word } from '../types';
import type { Anim, AnimType, Beat, El, Fill, Look, Palette } from './captions';

/**
 * Twenty trending caption looks (clean, bold hooks, glow and motion), drawn by the
 * same renderer as the others. Each caption is cut into short groups of words that
 * follow the voice, so a one-word style shows one word at a time.
 */

const HI = '"Mukta", "Nirmala UI"';
const HI_SERIF = '"Tiro Devanagari Hindi", "Nirmala UI"';
const INTER = `"Inter Variable", Inter, ${HI}, sans-serif`;
const POPPINS = `Poppins, "Inter Variable", ${HI}, sans-serif`;
const MONTSERRAT = `"Montserrat Variable", Montserrat, ${HI}, sans-serif`;
const ANTON = `Anton, ${HI}, sans-serif`;
const BEBAS = `"Bebas Neue", ${HI}, sans-serif`;
const ARCHIVO = `"Archivo Black", ${HI}, sans-serif`;
const PLAYFAIR = `"Playfair Display Variable", "Playfair Display", ${HI_SERIF}, serif`;
const DM_SERIF = `"DM Serif Display", ${HI_SERIF}, serif`;
const INSTRUMENT = `"Instrument Serif", ${HI_SERIF}, serif`;
const YELLOWTAIL = `Yellowtail, ${HI}, cursive`;

/** Every face these looks draw with, so they're ready before the first frame. */
export const TREND_FONTS = [
  '700 40px Poppins', '800 40px Poppins', 'italic 800 40px Poppins', 'italic 900 40px Poppins',
  '800 40px "Montserrat Variable"', '900 40px "Montserrat Variable"', '40px Anton', '40px "Bebas Neue"', '40px "Archivo Black"',
  'italic 700 40px "Playfair Display Variable"', 'italic 800 40px "Playfair Display Variable"', '40px "DM Serif Display"',
  'italic 40px "Instrument Serif"', '40px Yellowtail', '600 40px Mukta', '800 40px Mukta', '40px "Tiro Devanagari Hindi"',
];

export const TREND_GROUPS = ['Clean & premium', 'Bold hooks', 'Glow & motion'];

/* ---------- The looks, as numbers ---------- */

/** Sizes and offsets are fractions of the frame's height. */
interface Type {
  family: string;
  weight: number;
  size: number;
  fill: Fill;
  italic?: boolean;
  tracking?: number;
  upper?: boolean;
  /** Colour, blur, strength. */
  glow?: readonly [string, number, number];
  /** Opacity of a soft black shadow. */
  shadow?: number;
  /** Colour, x, y, blur, strength. */
  drop?: readonly [string, number, number, number, number];
  /** Colour, width. */
  stroke?: readonly [string, number];
  rotate?: number;
}
type Move = readonly [AnimType, number];

interface Spec {
  id: CaptionStyle;
  name: string;
  group: string;
  layout: 'line' | 'lead-hero' | 'two-line' | 'script-accent';
  /** Fewest and most words on screen at once. */
  chunk: readonly [number, number];
  /** Where the caption sits, down the frame. */
  y: number;
  base: Type;
  hero?: Type;
  accent?: Type;
  /** Splits a long line in two. */
  lines?: 2;
  /** Weight of the key word in a line. */
  key?: number;
  /** Karaoke: the word being said lights up. */
  active?: { color: string; scale: number };
  /** Each word comes in as it's said. */
  reveal?: 'fade-up' | 'blur';
  in: Move;
  heroIn?: Move;
  out: Move;
  /** Hero below the lead, and to the right. */
  dy?: number;
  dx?: number;
  heroFirst?: boolean;
  /** The lead hangs from this point, left-aligned. */
  leadLeft?: number;
  suffix?: string;
  numbers?: boolean;
  /** Delay and length of a band of light across the letters. */
  shine?: readonly [number, number];
  palettes?: Palette[];
  /** The hero's look for each palette. */
  tints?: Partial<Record<Palette, Partial<Type>>>;
}

const down = (...stops: [string, number][]): Fill => ({ stops });
const across = (...stops: [string, number][]): Fill => ({ stops, across: true });

const SPECS: Spec[] = [
  /* Clean & premium */
  {
    id: 'apple-clean', name: 'Clean Apple', group: 'Clean & premium', layout: 'line', chunk: [3, 5], lines: 2, y: 0.66,
    base: { family: INTER, weight: 600, size: 0.034, fill: '#FFFFFF', tracking: -0.01, shadow: 0.35 },
    key: 800, reveal: 'blur', in: ['fade', 0.15], out: ['blur-out', 0.2],
  },
  {
    id: 'smooth-cross', name: 'Smooth Cross', group: 'Clean & premium', layout: 'lead-hero', chunk: [2, 4], y: 0.62, dy: 0.045, dx: 0.04,
    base: { family: POPPINS, weight: 800, size: 0.046, fill: '#FFFFFF', shadow: 0.4 },
    hero: { family: PLAYFAIR, weight: 800, italic: true, size: 0.062, fill: across(['#6A3DFF', 0], ['#B26BFF', 1]), glow: ['#8A5CFF', 0.01, 0.5] },
    in: ['blur-scale-in', 0.32], heroIn: ['wipe-right', 0.3], out: ['blur-out', 0.2],
  },
  {
    id: 'smooth-fade', name: 'Smooth Fade', group: 'Clean & premium', layout: 'lead-hero', heroFirst: true, chunk: [2, 4], y: 0.64, dy: 0.045,
    base: { family: INTER, weight: 600, size: 0.02, fill: '#FFFFFF', tracking: 0.12, upper: true },
    hero: { family: BEBAS, weight: 400, size: 0.085, upper: true, tracking: 0.02, fill: down(['#FF8FA3', 0], ['#FF2D55', 1]), glow: ['#FF2D55', 0.016, 0.55] },
    in: ['fade', 0.5], heroIn: ['blur-scale-in', 0.5], out: ['fade-out', 0.4],
  },
  {
    id: 'smooth-slide', name: 'Smooth Slide', group: 'Clean & premium', layout: 'lead-hero', chunk: [2, 4], y: 0.62, dy: 0.042, dx: 0.07,
    base: { family: POPPINS, weight: 700, size: 0.044, fill: '#2EE6C5', glow: ['#2EE6C5', 0.008, 0.5] },
    hero: { family: INSTRUMENT, weight: 400, italic: true, size: 0.066, fill: '#FFFFFF', shadow: 0.4 },
    in: ['slide-left', 0.32], heroIn: ['slide-right', 0.36], out: ['fade-out', 0.2],
  },
  {
    id: 'metallic-serif', name: 'Metallic', group: 'Clean & premium', layout: 'line', chunk: [2, 3], y: 0.65,
    base: { family: PLAYFAIR, weight: 700, italic: true, size: 0.056, fill: down(['#FFFFFF', 0], ['#C9D0D6', 0.42], ['#6E767E', 0.55], ['#E7ECF0', 1]), shadow: 0.6 },
    shine: [0.2, 0.8], in: ['fade', 0.3], out: ['fade-out', 0.2],
  },
  {
    id: 'gold-serif-keyword', name: 'Gold Keyword', group: 'Clean & premium', layout: 'lead-hero', chunk: [2, 5], y: 0.62, dy: 0.05, dx: 0.08, suffix: '.',
    base: { family: INTER, weight: 700, size: 0.032, fill: '#FFFFFF', shadow: 0.45 },
    hero: { family: DM_SERIF, weight: 400, size: 0.078, tracking: -0.01, fill: down(['#FFE7A3', 0], ['#E8A63C', 0.55], ['#B9741C', 1]), shadow: 0.4 },
    reveal: 'fade-up', in: ['fade', 0.1], heroIn: ['blur-scale-in', 0.35], out: ['blur-out', 0.2],
  },

  /* Bold hooks */
  {
    id: 'shadow-pop', name: 'Shadow Pop', group: 'Bold hooks', layout: 'line', chunk: [1, 2], y: 0.64,
    base: { family: POPPINS, weight: 900, size: 0.068, fill: '#FFD400', tracking: -0.02, drop: ['#000000', 0.004, 0.006, 0, 0.95], stroke: ['#000000', 0.0018] },
    in: ['pop', 0.22], out: ['cut', 0],
  },
  {
    id: 'jatho-stack', name: 'Chrome Stack', group: 'Bold hooks', layout: 'two-line', chunk: [2, 5], y: 0.6, dy: 0.058,
    base: { family: ANTON, weight: 400, size: 0.056, fill: '#FFFFFF', upper: true, tracking: 0.01, shadow: 0.55 },
    hero: { family: ANTON, weight: 400, size: 0.066, upper: true, tracking: 0.01, fill: down(['#9FE0FF', 0], ['#1E8BFF', 1]), glow: ['#1E8BFF', 0.016, 0.7] },
    palettes: ['chrome', 'crimson'],
    tints: { crimson: { fill: down(['#FF6A6A', 0], ['#E0001B', 1]), glow: ['#FF1E2E', 0.016, 0.7] } },
    in: ['punch-in', 0.2], heroIn: ['punch-in', 0.22], out: ['cut', 0],
  },
  {
    id: 'bounce-stack', name: 'Bounce', group: 'Bold hooks', layout: 'two-line', chunk: [2, 4], y: 0.6, dy: 0.06,
    base: { family: POPPINS, weight: 900, size: 0.05, fill: 'transparent', stroke: ['#FFFFFF', 0.0022] },
    hero: { family: POPPINS, weight: 900, size: 0.072, fill: '#3DFF7A', tracking: -0.02, glow: ['#3DFF7A', 0.012, 0.6] },
    in: ['bounce', 0.45], heroIn: ['bounce', 0.5], out: ['drift-up-out', 0.18],
  },
  {
    id: 'broken-glitch', name: 'Glitch', group: 'Bold hooks', layout: 'line', chunk: [1, 2], y: 0.64,
    base: { family: ARCHIVO, weight: 400, size: 0.064, fill: '#FF1E3C', glow: ['#FF0030', 0.012, 0.6] },
    in: ['glitch', 0.35], out: ['glitch-out', 0.15],
  },
  {
    id: 'pure-white', name: 'Pure White', group: 'Bold hooks', layout: 'line', chunk: [1, 1], y: 0.64,
    base: { family: MONTSERRAT, weight: 800, size: 0.058, fill: '#FFFFFF', glow: ['#FFFFFF', 0.012, 0.45] },
    in: ['pop', 0.16], out: ['cut', 0],
  },
  {
    id: 'karaoke-highlight', name: 'Karaoke', group: 'Bold hooks', layout: 'line', chunk: [3, 4], y: 0.62,
    base: { family: MONTSERRAT, weight: 900, size: 0.044, fill: '#FFFFFF', upper: true, stroke: ['#000000', 0.0022], drop: ['#000000', 0, 0.004, 0.006, 0.8] },
    active: { color: '#FFE600', scale: 1.08 }, in: ['pop', 0.14], out: ['cut', 0],
  },
  {
    id: 'neon-money', name: 'Neon Money', group: 'Bold hooks', layout: 'lead-hero', chunk: [2, 4], y: 0.62, dy: 0.05, numbers: true,
    base: { family: INTER, weight: 800, size: 0.022, fill: '#FFFFFF', upper: true, tracking: 0.14 },
    hero: { family: ANTON, weight: 400, size: 0.084, upper: true, fill: '#5CFF8A', tracking: 0.01, glow: ['#2BFF6A', 0.018, 0.75] },
    in: ['fade', 0.12], heroIn: ['punch-in', 0.22], out: ['cut', 0],
  },
  {
    id: 'script-accent', name: 'Script Accent', group: 'Bold hooks', layout: 'script-accent', chunk: [2, 4], y: 0.62,
    base: { family: POPPINS, weight: 900, size: 0.082, fill: '#FFFFFF', upper: true, tracking: -0.02, shadow: 0.45 },
    accent: { family: YELLOWTAIL, weight: 400, size: 0.07, fill: '#C8FF3D', rotate: -8, shadow: 0.5 },
    in: ['blur-scale-in', 0.3], heroIn: ['wipe-right', 0.35], out: ['blur-out', 0.2],
  },

  /* Glow & motion */
  {
    id: 'shiny-sweep', name: 'Shiny', group: 'Glow & motion', layout: 'line', chunk: [2, 3], y: 0.65,
    base: { family: POPPINS, weight: 800, size: 0.052, fill: '#5EC4FF', glow: ['#2EA8FF', 0.014, 0.75] },
    shine: [0.1, 0.6], in: ['blur-scale-in', 0.3], out: ['fade-out', 0.15],
  },
  {
    id: 'sliding-neon', name: 'Sliding Neon', group: 'Glow & motion', layout: 'lead-hero', chunk: [2, 4], y: 0.62, dy: 0.042,
    base: { family: INTER, weight: 600, size: 0.022, fill: '#FFFFFF' },
    hero: { family: POPPINS, weight: 900, italic: true, size: 0.062, fill: '#3DFF6E', glow: ['#22FF55', 0.016, 0.8] },
    in: ['fade', 0.15], heroIn: ['slide-left', 0.3], out: ['slide-out-left', 0.2],
  },
  {
    id: 'super-trendy', name: 'Super Trendy', group: 'Glow & motion', layout: 'lead-hero', chunk: [2, 4], y: 0.62, dy: 0.05,
    base: { family: INTER, weight: 500, size: 0.032, fill: '#FFFFFF', shadow: 0.4 },
    hero: { family: POPPINS, weight: 900, size: 0.066, tracking: -0.02, fill: down(['#FFC93C', 0], ['#FF7A00', 1]), glow: ['#FF8A00', 0.01, 0.45] },
    reveal: 'fade-up', in: ['fade', 0.1], heroIn: ['fade-up', 0.25], out: ['fade-out', 0.18],
  },
  {
    id: 'hero-italic', name: 'Hero Italic', group: 'Glow & motion', layout: 'lead-hero', chunk: [2, 5], y: 0.6, dy: 0.04, leadLeft: 0.2,
    base: { family: INTER, weight: 500, size: 0.022, fill: '#FFFFFF' },
    hero: { family: POPPINS, weight: 900, italic: true, size: 0.074, tracking: -0.02, fill: across(['#4D7CFF', 0], ['#B44DFF', 1]), glow: ['#7A5CFF', 0.016, 0.65] },
    in: ['fade-up', 0.2], heroIn: ['blur-scale-in', 0.32], out: ['blur-out', 0.2],
  },
  {
    id: 'flicker-glow', name: 'Flicker Glow', group: 'Glow & motion', layout: 'line', chunk: [3, 5], y: 0.66,
    base: { family: INTER, weight: 700, size: 0.036, fill: '#FFF35C', glow: ['#FFE600', 0.014, 0.85] },
    in: ['flicker', 0.4], out: ['flicker-out', 0.2],
  },
  {
    id: 'gradient-text', name: 'Gradient', group: 'Glow & motion', layout: 'line', chunk: [2, 3], y: 0.65,
    base: { family: POPPINS, weight: 800, size: 0.054, fill: across(['#FF5A00', 0], ['#FFB000', 0.6], ['#FFE36B', 1]), shadow: 0.45 },
    reveal: 'fade-up', in: ['fade', 0.1], out: ['fade-out', 0.18],
  },
];

/** What each look's sample card says. */
export const TREND_SAMPLES: Partial<Record<CaptionStyle, string>> = {
  'apple-clean': 'this changed how I *edit*',
  'smooth-cross': 'make it *aesthetic*',
  'smooth-fade': 'I *miss* those days',
  'smooth-slide': 'the real *story*',
  'metallic-serif': 'pure *luxury*',
  'gold-serif-keyword': 'I don’t have *time*',
  'shadow-pop': 'no way',
  'jatho-stack': 'if you edit like *this*',
  'bounce-stack': 'quick *tips*',
  'broken-glitch': 'system *error*',
  'pure-white': 'simple',
  'karaoke-highlight': 'this is the *secret*',
  'neon-money': 'earn *$200*',
  'script-accent': 'king of *reels*',
  'shiny-sweep': 'brand new *feature*',
  'sliding-neon': 'next *level*',
  'super-trendy': 'this is *trending*',
  'hero-italic': 'type your *dream*',
  'flicker-glow': 'open after *midnight*',
  'gradient-text': 'level up *fast*',
};

/* ---------- Words ---------- */

const STOP = new Set(
  ('a an the and or but so to of in on at by for from with is am are was were be been it its this that these those i me my you your he she we they them our ' +
    'his her their do does did have has had will would can could just not no yes like um uh oh okay ok if as then than very really ' +
    'है हैं था थी थे के की का को में से और तो भी ही ये वो यह वह एक पर ने हम मैं तुम आप')
    .split(' '),
);
const clean = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}\p{M}$%₹']/gu, '');
const DEVANAGARI = /[ऀ-ॿ]/;

interface Item {
  w: Word;
  /** Its place in the caption, to find the word marked with stars. */
  i: number;
}

/** Splits the caption's words into groups that end at pauses, never on a weak word. */
function groups(words: Word[], lo: number, hi: number): Item[][] {
  const out: Item[][] = [];
  let cur: Item[] = [];
  words.forEach((w, i) => {
    cur.push({ w, i });
    const next = words[i + 1];
    const gap = next ? next.start - w.end : 1;
    const punct = /[.,!?;:।]$/.test(w.text);
    if (cur.length >= hi || (cur.length >= lo && (punct || gap >= 0.25)) || !next) {
      const carry: Item[] = [];
      while (next && !punct && cur.length > Math.max(lo, 1) && STOP.has(clean(cur[cur.length - 1].w.text))) carry.unshift(cur.pop()!);
      out.push(cur);
      cur = carry;
    }
  });
  if (cur.length) out.push(cur);
  if (lo > 1 && out.length > 1 && out[out.length - 1].length < lo && out[out.length - 2].length + out[out.length - 1].length <= hi + 1) {
    const last = out.pop()!;
    out[out.length - 1] = [...out[out.length - 1], ...last];
  }
  return out;
}

/** The word that carries the meaning: long, late, never a filler; numbers for money hooks. */
function hero(g: Item[], marked: number, numbers?: boolean) {
  let best = g.length - 1;
  let top = -Infinity;
  g.forEach((it, j) => {
    const c = clean(it.w.text);
    if (!c) return;
    let s = c.length + j * 0.15;
    if (STOP.has(c)) s -= 20;
    if (/\d/.test(c)) s += numbers ? 30 : 4;
    if (c.length <= 2) s -= 10;
    if (it.i === marked) s += 100;
    if (s > top) {
      top = s;
      best = j;
    }
  });
  return best;
}

/* ---------- Building a caption ---------- */

function build(spec: Spec, b: Beat): El[] {
  const all = groups(b.words, spec.chunk[0], spec.chunk[1]);
  // The group being said now; before the first word, the first.
  let gi = 0;
  all.forEach((g, k) => b.local >= g[0].w.start - 0.04 && (gi = k));
  const g = all[gi];
  if (!g?.length) return [];
  const next = all[gi + 1];
  const end = next ? next[0].w.start - 0.03 : b.dur;
  const out: Anim = { type: spec.out[0], at: Math.max(0.1, end - spec.out[1]), dur: spec.out[1] };
  const dev = g.some((it) => DEVANAGARI.test(it.w.text));
  const U = b.U;
  const tint = spec.tints?.[b.pal];
  const heroType = spec.hero && { ...spec.hero, ...tint };

  const make = (t: Type, ws: Item[], y: number, move: Move, o: { x?: number; align?: El['align']; key?: number; hero?: boolean } = {}): El => ({
    spans: ws.map((it, j) => {
      const text = t.upper ? it.w.text.toUpperCase() : it.w.text;
      const sp: El['spans'][number] = { text };
      if (spec.reveal && !o.hero) Object.assign(sp, { at: Math.max(0, it.w.start - 0.04), wordIn: spec.reveal });
      if (o.key === j && spec.key) sp.weight = spec.key;
      if (spec.active && !o.hero) {
        const until = ws[j + 1]?.w.start ?? end;
        if (b.local >= it.w.start && b.local < until) Object.assign(sp, { fill: spec.active.color, scale: spec.active.scale });
      }
      return sp;
    }),
    family: t.family,
    weight: t.weight,
    italic: t.italic,
    size: t.size * U,
    x: o.x ?? 0,
    y: y * U,
    align: o.align ?? 'center',
    fill: t.fill,
    // Spacing pulls Hindi letters off their headline, so Hindi goes without.
    tracking: dev ? 0 : t.tracking,
    fit: 0.88 * b.W,
    glow: t.glow && { color: t.glow[0], blur: t.glow[1] * U, alpha: t.glow[2] },
    shadow: t.shadow,
    drop: t.drop && { color: t.drop[0], x: t.drop[1] * U, y: t.drop[2] * U, blur: t.drop[3] * U, alpha: t.drop[4] },
    stroke: t.stroke && { color: t.stroke[0], width: t.stroke[1] * U },
    rotate: t.rotate,
    in: { type: move[0], at: Math.max(0, ws[0].w.start - 0.04), dur: move[1] },
    out,
  });
  const withShine = (el: El): El => (spec.shine ? { ...el, shine: { at: (el.in?.at ?? 0) + spec.shine[0], dur: spec.shine[1] } } : el);

  const hi = hero(g, b.marked, spec.numbers);
  const els: El[] = [];
  if (spec.layout === 'line') {
    const rows = spec.lines === 2 && g.length >= 4 ? [g.slice(0, Math.ceil(g.length / 2)), g.slice(Math.ceil(g.length / 2))] : [g];
    const rowH = spec.base.size * 1.25;
    let first = 0;
    rows.forEach((row, r) => {
      const key = hi >= first && hi < first + row.length ? hi - first : undefined;
      els.push({ ...withShine(make(spec.base, row, -((rows.length - 1) * rowH) / 2 + r * rowH, spec.in, { key })), behind: true });
      first += row.length;
    });
  } else if (spec.layout === 'lead-hero' || spec.layout === 'two-line') {
    const before = g.slice(0, hi);
    let word = spec.layout === 'two-line' ? g.slice(hi) : [g[hi]];
    const after = spec.layout === 'two-line' ? [] : g.slice(hi + 1);
    if (spec.suffix && !dev && !after.length && !/[.!?,]$/.test(word[word.length - 1].w.text))
      word = [...word.slice(0, -1), { ...word[word.length - 1], w: { ...word[word.length - 1].w, text: word[word.length - 1].w.text + spec.suffix } }];
    const dy = spec.dy ?? 0.05;
    const heroIn = spec.heroIn ?? spec.in;
    if (spec.heroFirst) {
      els.push({ ...make(heroType!, word, 0, heroIn, { hero: true }), behind: true });
      if (before.length + after.length) els.push(make(spec.base, [...before, ...after], dy, spec.in));
    } else {
      if (before.length) {
        const left = spec.leadLeft !== undefined;
        els.push(make(spec.base, before, 0, spec.in, { x: ((left ? spec.leadLeft! : 0.5 - (spec.dx ?? 0)) - 0.5) * b.W, align: left ? 'left' : 'center' }));
      }
      els.push({ ...make(heroType!, word, before.length ? dy : dy / 2, heroIn, { x: before.length ? (spec.dx ?? 0) * b.W : 0, hero: true }), behind: true });
      if (after.length) els.push(make({ ...spec.base, size: spec.base.size * 0.8 }, after, dy * 1.85 + (before.length ? 0 : -dy / 2), spec.in));
    }
  } else {
    // A small script word (of, the, का) tilted over a big line.
    const at = g.findIndex((it, j) => j > 0 && j < g.length - 1 && STOP.has(clean(it.w.text)) && clean(it.w.text).length <= 4);
    els.push({ ...make(spec.base, g.filter((_, j) => j !== at), 0, spec.in), behind: true });
    if (at >= 0) els.push({ ...make(spec.accent!, [g[at]], spec.base.size * 0.42, spec.heroIn ?? spec.in, { hero: true }), fit: undefined });
  }
  return els;
}

export const TREND_LOOKS: Look[] = SPECS.map((spec) => ({
  id: spec.id,
  name: spec.name,
  group: spec.group,
  anchor: [0.5, spec.y],
  palettes: spec.palettes ?? [],
  depth: true,
  build: (b: Beat) => build(spec, b),
}));
