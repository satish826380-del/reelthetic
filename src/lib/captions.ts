import type { CaptionStyle, Clip, Transform, Word } from '../types';
import { transformAt } from './clips.ts';
import { activeMotion } from './motionStyles.ts';
import { clamp } from './utils.ts';
import { TREND_LOOKS, TREND_GROUPS, TREND_FONTS } from './trendCaptions.ts';

/**
 * The caption looks, drawn to canvas by this one file in the preview, the style
 * picker and the exported video, so what you see is what you get.
 *
 * Each caption is a "beat": its words, when each is said, and one hero word
 * (the one that carries the meaning; wrap a word in *stars* to choose it).
 * A look turns a beat into a few positioned text elements with their motion.
 */

/* ---------- Colour ---------- */

export const PALETTES = {
  sky: ['#A9D3F8', '#5FA2E6', '#2F6FC0'],
  ice: ['#E6F3FF', '#9CCBF6', '#4F8FD8'],
  midnight: ['#7FB2FF', '#3D6FE0', '#1E3E9A'],
  yellow: ['#FFF04A', '#FFD000'],
  aqua: ['#F4FBFF', '#8FD3E0'],
  orange: ['#FFB067', '#F07A2A'],
  magenta: ['#F04FD8', '#C13CF0'],
  gold: ['#F7DA6A', '#E6AE24'],
  ember: ['#F4A03A', '#E2542B', '#B8262A'],
  sage: ['#CFE3B4', '#7FA86A'],
  lime: ['#F4F8CF', '#E9F0A8'],
  chrome: ['#9FE0FF', '#1E8BFF'],
  crimson: ['#FF6A6A', '#E0001B'],
} as const satisfies Record<string, readonly string[]>;
export type Palette = keyof typeof PALETTES;

const GLOW: Partial<Record<Palette, string>> = { sky: '#5AA0E8', ice: '#9CCBF6', midnight: '#5A8BFF', yellow: '#FFE600', gold: '#F2C84B', ember: '#F07A2A' };
const last = (p: Palette) => PALETTES[p][PALETTES[p].length - 1];

/* ---------- Elements ---------- */

/** A gradient with placed stops; `across` runs it left to right instead of top to bottom. */
export interface Grad {
  stops: readonly (readonly [string, number])[];
  across?: boolean;
}
export type Fill = string | readonly string[] | Grad;
export type AnimType =
  | 'fade' | 'fade-up' | 'blur-scale-in' | 'pop' | 'wipe-right' | 'glow-smear' | 'slide-left' | 'slide-right' | 'bounce' | 'punch-in' | 'flicker' | 'glitch'
  | 'blur-out' | 'fade-out' | 'cut' | 'slide-out-left' | 'drift-up-out' | 'flicker-out' | 'glitch-out';
export interface Anim {
  type: AnimType;
  /** Seconds from the start of the caption. */
  at: number;
  dur: number;
}
interface Font {
  family: string;
  weight: number;
  italic?: boolean;
}
export interface Span {
  text: string;
  fill?: Fill;
  weight?: number;
  /** Relative to the element's size. */
  scale?: number;
  /** When set, the word comes in on its own at this time (seconds from the caption's start). */
  at?: number;
  wordIn?: 'fade-up' | 'blur';
}
export interface El extends Font {
  spans: Span[];
  /** Pixels. */
  size: number;
  x: number;
  y: number;
  align: 'left' | 'center' | 'right';
  fill: Fill;
  opacity?: number;
  tracking?: number;
  /** Widest it may be, in pixels; the type shrinks to fit. */
  fit?: number;
  glow?: { color: string; alpha: number; /** Pixels. */ blur?: number };
  /** Opacity of a soft black shadow. */
  shadow?: number;
  /** A shadow with its own offset and colour, in pixels; blur 0 makes a hard sticker shadow. */
  drop?: { color: string; alpha: number; x: number; y: number; blur: number };
  /** An outline, in pixels. With fill 'transparent' the letters are outline only. */
  stroke?: { color: string; width: number };
  /** A band of light that crosses the letters once. */
  shine?: { at: number; dur: number };
  /** Degrees. */
  rotate?: number;
  box?: { kind: 'pill' | 'bar'; fill: Fill };
  /** Sits behind the person in the shot, when there's one to find. */
  behind?: boolean;
  in?: Anim;
  out?: Anim;
}

const INTER = '"Inter Variable", Inter, system-ui, "Nirmala UI", sans-serif';
const POPPINS = 'Poppins, "Inter Variable", "Nirmala UI", sans-serif';
const NUNITO = '"Nunito Variable", Nunito, "Inter Variable", sans-serif';
const CAPTION_FONTS = ['900 40px Poppins', '300 40px "Inter Variable"', 'italic 900 40px "Inter Variable"', '800 40px "Nunito Variable"', ...TREND_FONTS];

let fontsReady: Promise<unknown> | undefined;
export function loadCaptionFonts() {
  return fontsReady ??= Promise.allSettled(CAPTION_FONTS.map((f) => document.fonts.load(f, 'Aa क')));
}

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function setFont(c: Ctx, f: Font, size: number, tracking = 0) {
  c.font = `${f.italic ? 'italic ' : ''}${f.weight} ${size}px ${f.family}`;
  if ('letterSpacing' in c) c.letterSpacing = `${tracking * size}px`;
}

interface Laid {
  el: El;
  size: number;
  /** Left edge and width, in pixels from the caption's anchor. */
  left: number;
  w: number;
  parts: { text: string; x: number; size: number; weight: number; fill: Fill; at?: number; wordIn?: Span['wordIn'] }[];
}

/** Measures an element, shrinking it to its fit width. */
function lay(c: Ctx, el: El): Laid {
  const run = (size: number) => {
    let x = 0;
    const parts = el.spans.map((s, i) => {
      const weight = s.weight ?? el.weight;
      const sz = size * (s.scale ?? 1);
      setFont(c, { ...el, weight }, sz, el.tracking);
      const text = i < el.spans.length - 1 ? `${s.text} ` : s.text;
      const part = { text, x, size: sz, weight, fill: s.fill ?? el.fill, at: s.at, wordIn: s.wordIn };
      x += c.measureText(text).width;
      return part;
    });
    return { parts, w: x };
  };
  let size = el.size;
  let r = run(size);
  if (el.fit && r.w > el.fit) {
    size *= el.fit / r.w;
    r = run(size);
  }
  const left = el.align === 'left' ? el.x : el.align === 'right' ? el.x - r.w : el.x - r.w / 2;
  return { el, size, left, w: r.w, parts: r.parts };
}

const PILL = (size: number) => ({ x: size * 0.7, y: size * 0.26 });

function bounds(l: Laid) {
  const { el, size } = l;
  const pad = el.box?.kind === 'pill' ? PILL(size) : el.box ? { x: size * 0.18, y: 0 } : { x: 0, y: 0 };
  return { x0: l.left - pad.x, x1: l.left + l.w + pad.x, y0: el.y - size * 0.62 - pad.y, y1: el.y + size * 0.62 + pad.y };
}

const ease = (k: number) => 1 - (1 - k) ** 3;
const back = (k: number) => 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2;

const bounceOut = (k: number) => {
  if (k < 1 / 2.75) return 7.5625 * k * k;
  if (k < 2 / 2.75) return 7.5625 * (k -= 1.5 / 2.75) * k + 0.75;
  if (k < 2.5 / 2.75) return 7.5625 * (k -= 2.25 / 2.75) * k + 0.9375;
  return 7.5625 * (k -= 2.625 / 2.75) * k + 0.984375;
};
/** A neon sign catching: on, off, flutter, on. */
const FLICKER = [1, 0, 0.8, 0, 0, 1, 0.3, 1];
/** Repeatable noise for the glitch, so a paused frame stays still. */
const noise = (n: number) => {
  const x = Math.sin(n * 12.9898) * 43758.5453;
  return x - Math.floor(x);
};

/** `w` is the element's width, for gradients that run across it. */
function paint(c: Ctx, fill: Fill, size: number, w = 0) {
  if (typeof fill === 'string') return fill;
  if ('stops' in fill) {
    const g = fill.across ? c.createLinearGradient(0, 0, Math.max(1, w), 0) : c.createLinearGradient(0, -size * 0.45, 0, size * 0.45);
    for (const [color, at] of fill.stops) g.addColorStop(at, color);
    return g;
  }
  const g = c.createLinearGradient(0, -size * 0.45, 0, size * 0.45);
  fill.forEach((s, i) => g.addColorStop(i / Math.max(1, fill.length - 1), s));
  return g;
}

/** Draws one laid-out element at `local` seconds. `k` is how much the caption is scaled, for shadows. */
/** Returns whether anything was painted. */
function draw(c: Ctx, l: Laid, local: number, k: number): boolean {
  const { el, size } = l;
  let alpha = el.opacity ?? 1;
  let scale = 1;
  let dy = 0;
  let blur = 0;
  let wipe = 1;
  let smear = 0;
  let dx = 0;
  let glitch = 0;

  if (el.in) {
    if (local < el.in.at) return false;
    const p = clamp((local - el.in.at) / el.in.dur, 0, 1);
    const e = ease(p);
    if (el.in.type === 'fade') alpha *= p;
    else if (el.in.type === 'fade-up') {
      alpha *= e;
      dy = (1 - e) * size * 0.35;
    } else if (el.in.type === 'blur-scale-in') {
      alpha *= e;
      scale = 0.82 + 0.18 * e;
      blur = (1 - e) * size * 0.22;
    } else if (el.in.type === 'pop') {
      alpha *= clamp(p * 3, 0, 1);
      scale = p >= 1 ? 1 : 0.86 + 0.14 * back(p);
    } else if (el.in.type === 'wipe-right') wipe = e;
    else if (el.in.type === 'slide-left' || el.in.type === 'slide-right') {
      alpha *= clamp(p * 2.5, 0, 1);
      dx = (el.in.type === 'slide-left' ? 1 : -1) * (1 - e) * size * 2.5;
    } else if (el.in.type === 'bounce') {
      alpha *= clamp(p * 4, 0, 1);
      dy = -(1 - bounceOut(p)) * size * 1.4;
    } else if (el.in.type === 'punch-in') {
      alpha *= clamp(p * 3, 0, 1);
      scale = 1 + 0.35 * (1 - e);
    } else if (el.in.type === 'flicker') alpha *= p >= 1 ? 1 : FLICKER[Math.min(7, Math.floor(p * 8))];
    else if (el.in.type === 'glitch') {
      alpha *= clamp(p * 3, 0, 1);
      glitch = 1 - p;
    }
    else if (el.in.type === 'glow-smear') {
      alpha *= e;
      smear = 1 - e;
      blur = (1 - e) * size * 0.08;
    }
  }
  if (el.out && local >= el.out.at) {
    if (el.out.type === 'cut') return false;
    const p = clamp((local - el.out.at) / Math.max(0.001, el.out.dur), 0, 1);
    if (el.out.type === 'flicker-out') alpha *= p >= 1 ? 0 : FLICKER[7 - Math.min(7, Math.floor(p * 8))] * (1 - p * 0.5);
    else alpha *= 1 - p;
    if (el.out.type === 'blur-out') blur = Math.max(blur, p * size * 0.2);
    else if (el.out.type === 'slide-out-left') dx -= ease(p) * size * 2.5;
    else if (el.out.type === 'drift-up-out') dy -= ease(p) * size * 0.4;
    else if (el.out.type === 'glitch-out') glitch = Math.max(glitch, p);
  }
  if (glitch > 0) dx += (noise(Math.floor(local * 24)) - 0.5) * size * 0.3 * glitch;
  if (alpha <= 0.002) return false;

  c.save();
  c.globalAlpha *= alpha;
  c.translate(l.left + l.w / 2 + dx, el.y + dy);
  if (el.rotate) c.rotate((el.rotate * Math.PI) / 180);
  c.scale(scale, scale);
  c.translate(-l.w / 2, 0);
  if (blur > 0.4) c.filter = `blur(${blur * k}px)`;
  if (wipe < 1) {
    c.beginPath();
    c.rect(-size, -size * 2, (l.w + size * 2) * wipe, size * 4);
    c.clip();
  }

  if (el.box?.kind === 'pill') {
    const pad = PILL(size);
    c.fillStyle = paint(c, el.box.fill, size);
    c.shadowColor = 'rgba(0,0,0,.25)';
    c.shadowBlur = size * 0.6 * k;
    c.beginPath();
    c.roundRect(-pad.x, -size * 0.62 - pad.y, l.w + pad.x * 2, size * 1.24 + pad.y * 2, size);
    c.fill();
    c.shadowColor = 'transparent';
    c.strokeStyle = 'rgba(255,255,255,.9)';
    c.lineWidth = Math.max(1, size * 0.04);
    c.stroke();
  } else if (el.box?.kind === 'bar') {
    c.fillStyle = paint(c, el.box.fill, size);
    c.fillRect(-size * 0.18, size * 0.02, l.w + size * 0.36, size * 0.5);
  }

  c.textAlign = 'left';
  c.textBaseline = 'middle';
  /** Each word that comes in on its own: how far in it is, or null before it starts. */
  const word = (p: Laid['parts'][number]) => {
    if (p.at === undefined) return 1;
    if (local < p.at) return null;
    return ease(clamp((local - p.at) / 0.2, 0, 1));
  };
  const text = (p: Laid['parts'][number], fill: Fill | CanvasGradient | null, x = 0) => {
    const k = word(p);
    if (k === null) return;
    const solo = k < 1;
    if (solo) {
      c.save();
      c.globalAlpha *= k;
      if (p.wordIn === 'blur' && !blur) c.filter = `blur(${(1 - k) * p.size * 0.2 * k}px)`;
      else c.translate(0, (1 - k) * p.size * 0.35);
    }
    setFont(c, { ...el, weight: p.weight }, p.size, el.tracking);
    if (fill === null) {
      c.strokeStyle = el.stroke!.color;
      c.lineWidth = el.stroke!.width * (p.fill === 'transparent' ? 1 : 2);
      c.lineJoin = 'round';
      c.strokeText(p.text, p.x + x, 0);
    } else {
      c.fillStyle = typeof fill === 'object' && !Array.isArray(fill) && !('stops' in fill) ? (fill as CanvasGradient) : paint(c, fill as Fill, p.size, l.w);
      c.fillText(p.text, p.x + x, 0);
    }
    if (solo) c.restore();
  };
  const pass = (glow: boolean) => {
    if (el.stroke) for (const p of l.parts) text(p, null);
    for (const p of l.parts) text(p, p.fill);
    if (glow) {
      c.shadowColor = 'transparent';
      c.shadowOffsetX = 0;
      c.shadowOffsetY = 0;
    }
  };
  if (glitch > 0) {
    // Red and cyan copies pulled apart, as on a broken screen.
    const split = size * 0.1 * glitch;
    for (const [color, x] of [['rgba(255,0,60,.75)', -split], ['rgba(0,240,255,.75)', split]] as const) for (const p of l.parts) text(p, color, x);
  }
  if (smear > 0) {
    c.shadowColor = `rgba(240,79,216,${0.9 * smear})`;
    c.shadowBlur = size * 0.9 * smear * k;
    pass(true);
  } else if (el.glow) {
    c.shadowColor = hexAlpha(el.glow.color, el.glow.alpha);
    c.shadowBlur = (el.glow.blur ?? size * 0.45) * k;
    pass(true);
  } else if (el.drop) {
    c.shadowColor = hexAlpha(el.drop.color, el.drop.alpha);
    c.shadowBlur = el.drop.blur * k;
    c.shadowOffsetX = el.drop.x * k;
    c.shadowOffsetY = el.drop.y * k;
    pass(true);
  } else if (el.shadow) {
    c.shadowColor = `rgba(0,0,0,${el.shadow})`;
    c.shadowBlur = size * 0.25 * k;
    c.shadowOffsetY = size * 0.04 * k;
    pass(true);
    c.shadowOffsetY = 0;
  }
  pass(false);
  if (glitch > 0.15) {
    // One slice of the line knocked sideways.
    const top = (noise(Math.floor(local * 24) + 7) - 0.5) * size;
    c.save();
    c.beginPath();
    c.rect(-size, top, l.w + size * 2, size * 0.22);
    c.clip();
    c.translate((noise(Math.floor(local * 24) + 3) - 0.5) * size * 0.6 * glitch, 0);
    pass(false);
    c.restore();
  }
  if (el.shine && local >= el.shine.at && local <= el.shine.at + el.shine.dur) {
    // A white band crossing the letters, drawn only where they are.
    const q = (local - el.shine.at) / el.shine.dur;
    const mid = -0.3 * l.w + q * 1.6 * l.w;
    const band = c.createLinearGradient(mid - size, 0, mid + size, 0);
    band.addColorStop(0, 'rgba(255,255,255,0)');
    band.addColorStop(0.5, 'rgba(255,255,255,.85)');
    band.addColorStop(1, 'rgba(255,255,255,0)');
    for (const p of l.parts) text(p, band);
  }
  c.restore();
  return true;
}

export function hexAlpha(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

/* ---------- Beats ---------- */

export const tokens = (text: string) => text.split(/\s+/).filter(Boolean);
/** Caption text as shown, without the *stars* that mark the hero word. */
export const plain = (text: string) => text.replace(/\*/g, '');

export const STOP = new Set(
  ('a an the and or but so because if then than that this these those to of in on at by for from with about into over under up down out off as is am are was were be been being do does did have has had will would can could should may might must ' +
    'i me my mine you your yours he him his she her it its we us our they them their what which who whom how when where why not no just very really like um uh oh yeah okay ok well also too here there all some any every each one get got thing things way lot kind something everything nothing actually end go going gonna wanna let lets let\'s i\'m you\'re it\'s that\'s don\'t can\'t won\'t i\'ll we\'re they\'re')
    .split(' '),
);
export const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');

/** The word that carries the meaning. A word in *stars* always wins. */
function pickHero(words: string[]) {
  const marked = words.findIndex((w) => /\*/.test(w));
  if (marked >= 0) return marked;
  let best = 0;
  let score = -1;
  words.forEach((w, i) => {
    const b = bare(w);
    const n = b.length;
    let s = STOP.has(b) || n < 3 ? 0 : 10 + Math.min(n, 9) * 0.4 - (n > 10 ? 3 : 0);
    if (/^\d/.test(b)) s = 8;
    if (s > score) {
      score = s;
      best = i;
    }
  });
  return best;
}

/** When each word is said, in seconds from the start of the clip. */
export function wordTimes(clip: Clip): Word[] {
  const all = tokens(clip.text ?? '');
  if (clip.words?.length === all.length) return clip.words.map((w, i) => ({ ...w, text: all[i] }));
  const step = (clip.duration * 0.8) / Math.max(1, all.length);
  return all.map((text, i) => ({ text, start: i * step, end: (i + 1) * step }));
}

export interface Beat {
  /** Words as shown, stars removed. */
  words: Word[];
  hero: number;
  /** The word the user marked with *stars*, or -1. */
  marked: number;
  local: number;
  dur: number;
  /** One unit of type size: the frame's height. */
  U: number;
  W: number;
  pal: Palette;
}

const at = (b: Beat, i: number) => Math.max(0, b.words[i]?.start ?? 0);
const join = (ws: Word[]) => ws.map((w) => w.text).join(' ');
const spans = (text: string): Span[] => [{ text }];
const ended = (b: Beat, type: AnimType, dur: number): Anim => ({ type, at: Math.max(0.3, b.dur - dur), dur });

/** Lead words split between two corner slots: up to three on the left, one or two on the right. */
function corners(ws: Word[], preferRight: boolean): [Word[], Word[]] {
  if (!ws.length) return [[], []];
  if (ws.length === 1) return preferRight ? [[], ws] : [ws, []];
  if (ws.length === 2 && !preferRight) return [ws, []];
  const right = ws.length >= 5 ? 2 : 1;
  return [ws.slice(0, -right), ws.slice(-right)];
}

function sandwich(b: Beat): El[] {
  const size = 0.13 * b.U;
  const glow = GLOW[b.pal] ?? last(b.pal);
  const out = ended(b, 'blur-out', 0.2);
  const els: El[] = [
    {
      spans: spans(b.words[b.hero].text.toLowerCase()), family: POPPINS, weight: 900, size, x: 0, y: 0, align: 'center', fit: 0.88 * b.W, tracking: -0.03,
      fill: PALETTES[b.pal], opacity: 0.93, glow: { color: glow, alpha: b.pal === 'midnight' ? 0.45 : 0.3 }, behind: true,
      in: { type: 'blur-scale-in', at: Math.max(0, at(b, b.hero) - 0.04), dur: 0.35 }, out,
    },
  ];
  const small = (ws: Word[], first: number, x: number, y: number, align: El['align']): El | null =>
    ws.length
      ? { spans: spans(join(ws).toLowerCase()), family: INTER, weight: 300, size: 0.03 * b.U, x, y, align, fill: '#FFFFFF', shadow: 0.35, fit: 0.5 * b.W, in: { type: 'fade-up', at: at(b, first), dur: 0.22 }, out }
      : null;
  const dy = 0.55 * size;
  const lead = b.words.slice(0, b.hero);
  const tail = b.words.slice(b.hero + 1);
  const [ll, lr] = corners(lead, false);
  const [tl, tr] = corners(tail, true);
  els.push(
    ...[
      small(ll, 0, -0.4 * b.W, -dy, 'left'),
      small(lr, ll.length, 0.38 * b.W, -dy, 'right'),
      small(tl, b.hero + 1, -0.4 * b.W, dy, 'left'),
      small(tr, b.hero + 1 + tl.length, 0.38 * b.W, dy, 'right'),
    ].filter((e): e is El => !!e),
  );
  return els;
}

const SHOUT = new Set(['won\'t', 'wont', 'never', 'only', 'not', 'no', 'can\'t', 'cant', 'don\'t', 'dont', 'always', 'every', 'must', 'stop']);
const shout = (w: string) => (SHOUT.has(bare(w)) ? w.toUpperCase() : w.toLowerCase());
const heroGlow = (p: Palette) => (p === 'yellow' ? { color: '#FFE600', alpha: 0.45 } : undefined);

function hookStack(b: Beat, c: Ctx): El[] {
  const size = 0.095 * b.U;
  const hero: El = {
    spans: spans(shout(b.words[b.hero].text)), family: INTER, weight: 900, italic: true, size, x: 0, y: 0, align: 'center', fit: 0.74 * b.W, tracking: -0.04,
    fill: PALETTES[b.pal], glow: heroGlow(b.pal), behind: true, in: { type: 'blur-scale-in', at: at(b, b.hero), dur: 0.28 },
  };
  const h = lay(c, hero);
  const side = (ws: Word[], first: number, x: number, y: number, align: El['align']): El | null =>
    ws.length
      ? { spans: spans(join(ws)), family: INTER, weight: 700, italic: true, size: 0.048 * b.U, x, y, align, fill: '#FFFFFF', shadow: 0.3, fit: 0.8 * b.W, in: { type: 'pop', at: at(b, first), dur: 0.16 } }
      : null;
  return [
    hero,
    side(b.words.slice(0, b.hero), 0, h.left + 0.04 * b.W, -0.66 * h.size, 'left'),
    side(b.words.slice(b.hero + 1), b.hero + 1, h.left + h.w, 0.68 * h.size, 'right'),
  ].filter((e): e is El => !!e);
}

function openingHook(b: Beat): El[] {
  const line = 0.05 * b.U;
  const before = b.words.slice(0, b.hero);
  const after = b.words.slice(b.hero + 1);
  const num = before.findIndex((w) => /\d/.test(w.text));
  const cut = num >= 0 ? Math.max(0, num - 1) : Math.ceil(before.length / 2);
  const rows: { el: El; h: number }[] = [];
  const add = (el: El, h: number) => rows.push({ el, h });
  const first = before.slice(0, cut);
  const second = before.slice(cut);
  if (first.length) add({ spans: spans(join(first)), family: INTER, weight: 800, size: line, x: 0, y: 0, align: 'center', fill: '#FFFFFF', shadow: 0.3, fit: 0.84 * b.W, in: { type: 'glow-smear', at: at(b, 0), dur: 0.3 } }, line * 0.82);
  if (second.length)
    add(
      {
        spans: second.map((w) => (/\d/.test(w.text) ? { text: w.text, fill: PALETTES.magenta, weight: 900, scale: 1.6 } : { text: w.text })),
        family: INTER, weight: 800, size: line, x: 0, y: 0, align: 'center', fill: '#FFFFFF', shadow: 0.3, fit: 0.84 * b.W, in: { type: 'glow-smear', at: at(b, cut), dur: 0.3 },
      },
      line * (num >= 0 ? 1.25 : 0.82),
    );
  const size = 0.1 * b.U;
  add(
    { spans: spans(shout(b.words[b.hero].text)), family: INTER, weight: 900, italic: true, size, x: 0, y: 0, align: 'center', fit: 0.86 * b.W, tracking: -0.04, fill: PALETTES[b.pal], glow: heroGlow(b.pal), behind: true, in: { type: 'glow-smear', at: at(b, b.hero), dur: 0.3 } },
    size * 0.8,
  );
  if (after.length)
    add({ spans: spans(join(after).toLowerCase()), family: INTER, weight: 900, size: 0.07 * b.U, x: 0, y: 0, align: 'center', fit: 0.9 * b.W, tracking: -0.04, fill: '#FFFFFF', opacity: 0.35, behind: true, in: { type: 'glow-smear', at: at(b, b.hero + 1), dur: 0.3 } }, 0.07 * b.U * 0.8);
  const total = rows.reduce((n, r) => n + r.h, 0);
  let y = -total / 2;
  return rows.map((r) => {
    const el = { ...r.el, y: y + r.h / 2 };
    y += r.h;
    return el;
  });
}

/** Lowercase, keeping I and names mid-sentence. */
function quiet(ws: Word[]) {
  return ws.map((w, i) => {
    const prev = ws[i - 1]?.text ?? '.';
    const name = i > 0 && /^\p{Lu}/u.test(w.text) && !/[.?!]$/.test(prev);
    return { ...w, text: name || /^I('|$)/.test(w.text) ? w.text : w.text.toLowerCase() };
  });
}

function oneWord(b: Beat): El[] {
  // Two-letter words ride along with the next, so the screen doesn't flicker.
  const groups: { text: string; start: number }[] = [];
  let carry: Word | null = null;
  for (const w of quiet(b.words)) {
    if (carry) {
      groups.push({ text: `${carry.text} ${w.text}`, start: carry.start });
      carry = null;
    } else if (bare(w.text).length <= 2 && w !== b.words[b.words.length - 1]) carry = w;
    else groups.push({ text: w.text, start: w.start });
  }
  if (carry) groups.push({ text: carry.text, start: carry.start });
  let i = 0;
  groups.forEach((g, k) => b.local >= g.start - 0.02 && (i = k));
  const g = groups[i];
  if (!g) return [];
  return [{ spans: spans(g.text), family: INTER, weight: 600, italic: true, size: 0.05 * b.U, x: 0, y: 0, align: 'center', fill: '#FFFFFF', shadow: 0.4, fit: 0.86 * b.W, in: { type: 'pop', at: Math.max(0, g.start), dur: 0.12 } }];
}

const PAYOFF = /^(\$|₹|€|£)?\d|\d(x|%|k|m)$|^(cost|costs|revenue|growth|grow|grew|profit|profits|money|sales|results?|clients|patients|customers|views|followers|income|leads|save|saved|free|double|triple)$/i;

function subtitle(b: Beat): El[] {
  const ws = quiet(b.words);
  const hit = ws.findIndex((w) => PAYOFF.test(bare(w.text)) || PAYOFF.test(w.text));
  return [
    {
      spans: ws.map((w, i) => (i === hit ? { text: w.text, fill: PALETTES[b.pal], weight: 700 } : { text: w.text })),
      family: INTER, weight: 400, size: 0.028 * b.U, x: 0, y: 0, align: 'center', tracking: 0.005, fill: '#FFFFFF', shadow: 0.35, fit: 0.8 * b.W,
      in: { type: 'fade', at: 0, dur: 0.12 }, out: ended(b, 'fade-out', 0.1),
    },
  ];
}

function keywordStack(b: Beat): El[] {
  // Product and people's names often run to two capitalised words, either side of the hero.
  const cap = (i: number) => i > 0 && /^\p{Lu}/u.test(b.words[i]?.text ?? '') && !/^I('|$)/.test(b.words[i].text);
  let from = b.hero;
  let end = b.hero + 1;
  if (cap(b.hero) && cap(end)) end++;
  else if (cap(b.hero) && cap(b.hero - 1)) from--;
  const out = ended(b, 'fade-out', 0.25);
  const lead = b.words.slice(0, from);
  const tail = b.words.slice(end);
  const size = 0.068 * b.U;
  const gap = 0.052 * b.U;
  return ([
    lead.length && { spans: spans(join(lead)), family: INTER, weight: 400, size: 0.03 * b.U, x: 0, y: -gap, align: 'left', fill: '#FFFFFF', shadow: 0.3, fit: 0.8 * b.W, in: { type: 'fade-up', at: 0, dur: 0.2 }, out },
    {
      spans: spans(join(b.words.slice(from, end))), family: INTER, weight: 800, size, x: 0, y: 0, align: 'left', tracking: -0.02, fit: 0.8 * b.W,
      fill: PALETTES[b.pal], glow: { color: GLOW[b.pal] ?? last(b.pal), alpha: 0.35 }, in: { type: 'wipe-right', at: at(b, from), dur: 0.35 }, out,
    },
    tail.length && { spans: spans(join(tail)), family: INTER, weight: 600, size: 0.03 * b.U, x: 0, y: gap, align: 'left', fill: last(b.pal), opacity: 0.85, fit: 0.8 * b.W, in: { type: 'fade-up', at: at(b, end), dur: 0.2 }, out },
  ] as (El | 0)[]).filter((e): e is El => !!e);}

function pill(b: Beat): El[] {
  const ws = b.words;
  const lead = ws.length >= 4 ? ws.slice(0, 2) : [];
  const body = ws.slice(lead.length);
  const size = 0.042 * b.U;
  const els: El[] = [
    {
      spans: body.map((w, i) => (i === body.length - 1 ? { text: w.text.toLowerCase(), fill: PALETTES[b.pal] } : { text: w.text.toLowerCase() })),
      family: INTER, weight: 800, size, x: 0, y: 0, align: 'center', fill: '#1E1E1E', fit: 0.74 * b.W, tracking: -0.01,
      box: { kind: 'pill', fill: ['rgba(255,255,255,.9)', 'rgba(236,236,236,.82)'] }, in: { type: 'pop', at: 0, dur: 0.22 }, out: ended(b, 'fade-out', 0.2),
    },
  ];
  if (lead.length)
    els.push({ spans: spans(join(lead).toLowerCase()), family: INTER, weight: 500, size: 0.024 * b.U, x: 0, y: -size * 1.25, align: 'center', fill: '#FFFFFF', shadow: 0.4, in: { type: 'fade-up', at: 0, dur: 0.2 }, out: ended(b, 'fade-out', 0.2) });
  return els;
}

function nameTitle(b: Beat): El[] {
  const ws = b.words;
  const k = ws.length >= 3 ? 2 : ws.length >= 2 ? 1 : ws.length;
  const lead = ws.slice(0, ws.length - k);
  const name = ws.slice(ws.length - k);
  const size = 0.06 * b.U;
  const out: Anim = { type: 'fade-out', at: Math.max(0.5, Math.min(at(b, ws.length - k) + 2, b.dur - 0.25)), dur: 0.25 };
  return ([
    lead.length && { spans: spans(join(lead).toLowerCase()), family: INTER, weight: 400, size: 0.024 * b.U, x: 0, y: -size * 0.85, align: 'left', fill: '#FFFFFF', shadow: 0.4, fit: 0.6 * b.W, in: { type: 'fade-up', at: 0, dur: 0.2 }, out },
    { spans: spans(join(name)), family: INTER, weight: 800, size, x: 0, y: 0, align: 'left', fill: '#FFFFFF', shadow: 0.25, fit: 0.55 * b.W, tracking: -0.02, box: { kind: 'bar', fill: PALETTES[b.pal] }, in: { type: 'wipe-right', at: at(b, ws.length - k), dur: 0.35 }, out },
  ] as (El | 0)[]).filter((e): e is El => !!e);}

function brollWord(b: Beat): El[] {
  return [{ spans: spans(b.words[b.hero].text.toLowerCase()), family: NUNITO, weight: 800, size: 0.06 * b.U, x: 0, y: 0, align: 'center', fill: PALETTES[b.pal], shadow: 0.35, fit: 0.86 * b.W, in: { type: 'pop', at: 0, dur: 0.12 } }];
}

/* ---------- Looks ---------- */

export interface Look {
  id: CaptionStyle;
  name: string;
  group: string;
  /** Where the caption sits, as a fraction of the frame, before it's moved. */
  anchor: [number, number];
  palettes: Palette[];
  /** Starts with specific elements behind the speaker. */
  depth?: boolean;
  build: (b: Beat, c: Ctx) => El[];
}

export const CAPTION_GROUPS = ['Depth sandwich', 'Hook stack', 'Editorial', ...TREND_GROUPS];

export const CAPTION_PRESETS: Look[] = [
  { id: 'sandwich', name: 'Sky', group: 'Depth sandwich', anchor: [0.5, 0.31], palettes: ['sky'], depth: true, build: sandwich },
  { id: 'sandwich-ice', name: 'Ice', group: 'Depth sandwich', anchor: [0.5, 0.31], palettes: ['ice'], depth: true, build: sandwich },
  { id: 'sandwich-midnight', name: 'Midnight', group: 'Depth sandwich', anchor: [0.5, 0.31], palettes: ['midnight'], depth: true, build: sandwich },
  { id: 'hook', name: 'Opening hook', group: 'Hook stack', anchor: [0.5, 0.3], palettes: ['yellow', 'aqua', 'orange'], depth: true, build: openingHook },
  { id: 'punch', name: 'Punch stack', group: 'Hook stack', anchor: [0.5, 0.31], palettes: ['yellow', 'aqua', 'orange'], depth: true, build: hookStack },
  { id: 'oneword', name: 'One word italic', group: 'Hook stack', anchor: [0.5, 0.58], palettes: [], build: oneWord },
  { id: 'subtitle', name: 'Subtitle', group: 'Editorial', anchor: [0.5, 0.57], palettes: ['gold', 'ember', 'sage'], build: subtitle },
  { id: 'keyword', name: 'Keyword stack', group: 'Editorial', anchor: [0.1, 0.24], palettes: ['gold', 'ember', 'sage'], build: keywordStack },
  { id: 'pill', name: 'Glass pill', group: 'Editorial', anchor: [0.5, 0.22], palettes: ['gold', 'ember', 'sage'], build: pill },
  { id: 'name', name: 'Name title', group: 'Editorial', anchor: [0.56, 0.3], palettes: ['gold', 'ember', 'sage'], build: nameTitle },
  { id: 'broll', name: 'B-roll word', group: 'Editorial', anchor: [0.5, 0.5], palettes: ['lime', 'gold', 'sage'], build: brollWord },
  ...TREND_LOOKS,
];

export const presetOf = (id?: CaptionStyle) => CAPTION_PRESETS.find((p) => p.id === id) ?? CAPTION_PRESETS[0];
export const palettesOf = (id?: CaptionStyle) => presetOf(id).palettes.map((p) => ({ id: p, stops: PALETTES[p] }));
const paletteOf = (clip: Clip) => {
  const options = presetOf(clip.captionStyle).palettes;
  return (options.find((p) => p === clip.color) ?? options[0] ?? 'gold') as Palette;
};

function elements(c: Ctx, clip: Clip, local: number, W: number, H: number) {
  const timed = wordTimes(clip);
  const words = timed.map((w) => ({ ...w, text: plain(w.text) }));
  if (!words.some((w) => w.text)) return [];
  const raw = timed.map((w) => w.text);
  const b: Beat = { words, hero: pickHero(raw), marked: raw.findIndex((w) => /\*/.test(w)), local, dur: clip.duration, U: H, W, pal: paletteOf(clip) };
  const [ax] = presetOf(clip.captionStyle).anchor;
  // Nothing runs off the frame: shift anything too wide back inside the safe area.
  const lo = (0.06 - ax) * W;
  const hi = (0.94 - ax) * W;
  return presetOf(clip.captionStyle)
    .build(b, c)
    .map((el) => lay(c, { ...el, fit: Math.min(el.fit ?? Infinity, hi - lo) }))
    .map((l) => ({ ...l, left: clamp(l.left, lo, hi - l.w) }));
}

let scratch: CanvasRenderingContext2D | null = null;
const measurer = () => (scratch ??= document.createElement('canvas').getContext('2d')!);

/** A caption's box in a W × H frame, around its anchor, before its own transform. */
export function measureCaption(clip: Clip, local: number, W: number, H: number) {
  const laid = elements(measurer(), clip, local, W, H);
  const [ax, ay] = presetOf(clip.captionStyle).anchor;
  if (!laid.length) return { x0: -20, x1: 20, y0: -10, y1: 10, ax, ay };
  const b = laid.map(bounds);
  return { x0: Math.min(...b.map((r) => r.x0)), x1: Math.max(...b.map((r) => r.x1)), y0: Math.min(...b.map((r) => r.y0)), y1: Math.max(...b.map((r) => r.y1)), ax, ay };
}

/** Keep the user's position when it fits. The renderer reserves the lower 40% for speech. */
export function fitBelowGraphic(t: Transform, box: ReturnType<typeof measureCaption>, W: number, H: number, top: number) {
  const { x0, x1, y0, y1, ax, ay } = box;
  const a = t.rotation * Math.PI / 180;
  const cos = Math.cos(a), sin = Math.sin(a);
  const width = Math.abs((x1 - x0) * cos) + Math.abs((y1 - y0) * sin);
  const height = Math.abs((x1 - x0) * sin) + Math.abs((y1 - y0) * cos);
  const scale = Math.min(t.scale, 0.84 * W / width, (0.89 - top) * H / height);
  const dx = ((x0 + x1) * cos - (y0 + y1) * sin) * scale / (2 * W);
  const dy = ((x0 + x1) * sin + (y0 + y1) * cos) * scale / (2 * H);
  const rx = width * scale / (2 * W), ry = height * scale / (2 * H);
  const x = clamp(t.x, (0.08 + rx - ax - dx) * 100, (0.92 - rx - ax - dx) * 100);
  const y = clamp(t.y, (top + ry - ay - dy) * 100, (0.89 - ry - ay - dy) * 100);
  return { ...t, x, y, scale };
}

/** Preview, hit testing and export all use the same source-time decision. Never edit the timeline. */
export function captionsForFrame(shot: Clip | undefined, now: number, captions: Clip[], W: number, H: number): Clip[] {
  if (!captions.length || !shot || !activeMotion(shot, now)) return captions;
  // Older full-frame renders have no reserved space.
  if (!shot.motion?.showCaptions) return [];
  const video = transformAt(shot, now - shot.start);
  const aspect = shot.motion.aspect === '16:9' ? 16 / 9 : shot.motion.aspect === '1:1' ? 1 : 9 / 16;
  const cover = Math.max(1, W / H / aspect) * video.scale;
  const top = Math.max(0.61, 0.55 + video.y / 100 + cover * (0.06 + 0.29 * Math.abs(Math.sin(video.rotation * Math.PI / 180))));
  if (top > 0.79 || Math.abs(video.rotation) > 90) return [];
  const clip = captions.reduce((a, b) => a.start > b.start ? a : b);
  const local = now - clip.start;
  const transform = fitBelowGraphic(transformAt(clip, local), measureCaption(clip, local, W, H), W, H, top);
  return [{ ...clip, keyframes: [], transform }];
}

/** Moves the canvas to where a transformed layer sits. Captions pass their look's anchor. */
export function place(c: Ctx, t: Transform, W: number, H: number, anchor: [number, number] = [0.5, 0.5]) {
  c.translate(anchor[0] * W + (t.x / 100) * W, anchor[1] * H + (t.y / 100) * H);
  c.rotate((t.rotation * Math.PI) / 180);
  c.scale(t.scale, t.scale);
}

/** Keep each preset’s default until the user chooses a layer. */
export const layerOf = (clip: Pick<Clip, 'layer' | 'captionStyle'>) => clip.layer ?? (presetOf(clip.captionStyle).depth ? 'behind' : 'front');

export const hasDepth = (clip: Clip) => layerOf(clip) === 'behind' && !!clip.text?.trim();

/**
 * Draws one caption at `local` seconds into its clip. `part` picks the elements
 * behind the speaker or in front, so a cut-out of the person can go between them.
 */
/** Returns how many elements were painted. */
export function drawCaption(c: Ctx, clip: Clip, local: number, W: number, H: number, part: 'all' | 'behind' | 'front' = 'all'): number {
  if (!clip.text?.trim()) return 0;
  let painted = 0;
  const t = transformAt(clip, local);
  c.save();
  const preset = presetOf(clip.captionStyle);
  place(c, t, W, H, preset.anchor);
  c.globalAlpha = clamp(t.opacity, 0, 1);
  // Styles without a separate emphasis layer move the entire caption together.
  const behind = layerOf(clip) === 'behind';
  const back = (l: Laid) => behind && (!preset.depth || !!l.el.behind);
  for (const l of elements(c, clip, local, W, H)) if ((part === 'all' || (part === 'behind') === back(l)) && draw(c, l, local, t.scale)) painted++;
  c.restore();
  return painted;
}

/**
 * A key that changes exactly when the caption would look different at `local`: what is laid out and
 * where, plus the output frame for any element that is mid-animation. A caption whose animations have
 * all settled keeps the same key, so the preview reuses its cached layer instead of drawing it again.
 */
export function captionState(clip: Clip, local: number, W: number, H: number, fps = 30): string {
  if (!clip.text?.trim()) return '-';
  const t = transformAt(clip, local);
  const frame = Math.floor(local * fps);
  const within = (at: number, dur: number) => local >= at && local < at + dur;
  const out: string[] = [`${t.x},${t.y},${t.scale},${t.rotation},${t.opacity}`];
  for (const l of elements(measurer(), clip, local, W, H)) {
    const { el } = l;
    let phase = '';
    if (el.in) phase += local < el.in.at ? 'i0' : within(el.in.at, el.in.dur) ? `i${frame}` : 'i1';
    if (el.out) phase += local < el.out.at ? 'o0' : within(el.out.at, Math.max(0.001, el.out.dur)) ? `o${frame}` : 'o1';
    if (el.shine && local >= el.shine.at && local <= el.shine.at + el.shine.dur) phase += `s${frame}`;
    for (const p of l.parts) if (p.at !== undefined) phase += local < p.at ? '0' : within(p.at, 0.2) ? `w${frame}` : '1';
    out.push(`${l.parts.map((p) => p.text).join('')}@${l.left.toFixed(1)},${el.y.toFixed(1)},${l.size.toFixed(1)}:${phase}`);
  }
  return out.join('|');
}

/** A look drawn as a sample, fitted to a W × H card. Laid out as for a 9:16 reel. */
export function drawSample(c: Ctx, clip: Clip, local: number, W: number, H: number) {
  const laid = elements(c, clip, clip.duration, 360, 640);
  if (!laid.length) return;
  const b = laid.map(bounds);
  const x0 = Math.min(...b.map((r) => r.x0));
  const x1 = Math.max(...b.map((r) => r.x1));
  const y0 = Math.min(...b.map((r) => r.y0));
  const y1 = Math.max(...b.map((r) => r.y1));
  const k = Math.min((W * 0.86) / (x1 - x0), (H * 0.78) / (y1 - y0), 2.4);
  c.save();
  c.translate(W / 2 - ((x0 + x1) / 2) * k, H / 2 - ((y0 + y1) / 2) * k);
  c.scale(k, k);
  for (const l of elements(c, clip, local, 360, 640)) draw(c, l, local, k);
  c.restore();
}

/** Keeps word timing through a text edit when the number of words hasn't changed. */
export function retext(words: Word[] | undefined, text: string): Word[] | undefined {
  const all = tokens(text);
  return words?.length === all.length ? words.map((w, i) => ({ ...w, text: all[i] })) : undefined;
}
