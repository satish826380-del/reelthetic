/**
 * Effects that open a reel: the first moments of the video are revealed with one of 21 looks,
 * each with its own sound. The looks and sounds follow the transition-reveal-20 set: here the
 * outgoing shot is black, so each one reveals the video (the Flash effect plays on the video itself).
 *
 * Everything is drawn with the canvas 2D API, so the preview and the exported file look the same.
 */

export const START_FX = [
  { id: 'film-burn', name: 'Film burn', dur: 0.7, sound: 'whoosh', look: 'Orange light leak burns in' },
  { id: 'camera-flash', name: 'Camera flash', dur: 0.4, sound: 'shutter', look: 'White flash, then the shot' },
  { id: 'whip-pan', name: 'Whip pan', dur: 0.4, sound: 'whoosh', look: 'Slides in with heavy motion blur' },
  { id: 'glitch-mask', name: 'Glitch', dur: 0.5, sound: 'glitch', look: 'Bands flip in with RGB jitter' },
  { id: 'teleport-flash', name: 'Teleport', dur: 0.55, sound: 'riser-hit', look: 'Push to white, lands zoomed with bloom' },
  { id: 'grid-tiles', name: 'Grid', dur: 0.8, sound: 'ticks', look: 'Builds from a grid of tiles' },
  { id: 'light-sweep', name: 'Light sweep', dur: 0.7, sound: 'shimmer', look: 'A beam of light sweeps it in' },
  { id: 'pixel-dissolve', name: 'Pixel', dur: 0.5, sound: 'glitch', look: 'Big pixels resolve into the shot' },
  { id: 'lights-on', name: 'Lights on', dur: 0.9, sound: 'switch', look: 'Flickers on like a tube light' },
  { id: 'fisheye', name: 'Fisheye', dur: 0.5, sound: 'whoosh', look: 'Lens bulge and zoom' },
  { id: 'zoom-punch', name: 'Zoom punch', dur: 0.45, sound: 'whoosh-hit', look: 'Zooms out of a radial blur' },
  { id: 'invert-flash', name: 'Invert', dur: 0.5, sound: 'hit', look: 'Negative and black-and-white strobe' },
  { id: 'stripe-wipe', name: 'Stripes', dur: 0.7, sound: 'ticks', look: 'Slats wipe in, up and down' },
  { id: 'spin-blur', name: 'Spin', dur: 0.55, sound: 'whoosh', look: 'Spins in with rotational blur' },
  { id: 'impact-shake', name: 'Impact', dur: 0.55, sound: 'hit', look: 'Hard hit, shake and colour split' },
  { id: 'iris-circle', name: 'Iris', dur: 0.65, sound: 'pop', look: 'A ringed circle opens on the face' },
  { id: 'ink-dissolve', name: 'Ink', dur: 0.8, sound: 'shimmer', look: 'Ink blots spread the shot in' },
  { id: 'smooth-push', name: 'Push', dur: 0.45, sound: 'whoosh', look: 'Pushes up with motion blur' },
  { id: 'vhs-tear', name: 'VHS', dur: 0.5, sound: 'static', look: 'Tape tearing, scanlines, noise' },
  { id: 'lens-blur', name: 'Lens blur', dur: 0.7, sound: 'soft', look: 'Soft bokeh glow, then focus' },
  { id: 'subject-flash', name: 'Flash', dur: 0.6, sound: 'flash-hit', look: 'The speaker glows white, the room goes dark' },
] as const;

export type StartFxId = (typeof START_FX)[number]['id'];
type Sound = (typeof START_FX)[number]['sound'];

export const fxOf = (id: StartFxId | null | undefined) => START_FX.find((f) => f.id === id) ?? null;
/** Seconds the effect lasts at the start of the reel. */
export const fxLength = (id: StartFxId | null | undefined) => fxOf(id)?.dur ?? 0;
/** Effects that play on the video itself rather than revealing it, and need the speaker found. */
export const NEEDS_PERSON: readonly StartFxId[] = ['subject-flash'];
/** Where the hit lands, as a share of the effect: the moment the video is seen. */
const cutOf = (id: StartFxId) => (id === 'impact-shake' || id === 'subject-flash' ? 0.3 : 0.5);

/* ---------- Helpers ---------- */

type Ctx = CanvasRenderingContext2D;
type Src = CanvasImageSource;

const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const easeIO = (x: number) => ((x = clamp(x)), x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const easeOut = (x: number) => 1 - (1 - clamp(x)) ** 3;
const easeIn = (x: number) => clamp(x) ** 3;
const bump = (p: number, c = 0.5, w = 0.5) => clamp(1 - Math.abs(p - c) / w);

/** A small seeded random generator, so the preview and the export make the same choices. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pool = new Map<string, HTMLCanvasElement>();
/** A scratch canvas of its own for each use, reused frame to frame. */
function scratch(key: string, w: number, h: number) {
  let cv = pool.get(key);
  if (!cv) pool.set(key, (cv = document.createElement('canvas')));
  if (cv.width !== w || cv.height !== h) {
    cv.width = w;
    cv.height = h;
  }
  const k = cv.getContext('2d')!;
  k.setTransform(1, 0, 0, 1, 0, 0);
  k.globalAlpha = 1;
  k.globalCompositeOperation = 'source-over';
  k.filter = 'none';
  k.imageSmoothingEnabled = true;
  k.clearRect(0, 0, w, h);
  return k;
}

function paint(c: Ctx, src: Src, W: number, H: number, alpha = 1, filter = 'none', op: GlobalCompositeOperation = 'source-over') {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  c.filter = filter;
  c.globalCompositeOperation = op;
  c.drawImage(src, 0, 0, W, H);
  c.restore();
}

function flat(c: Ctx, color: string, W: number, H: number, alpha = 1, op: GlobalCompositeOperation = 'source-over') {
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = clamp(alpha);
  c.globalCompositeOperation = op;
  c.fillStyle = color;
  c.fillRect(0, 0, W, H);
  c.restore();
}

/** Draws `src` scaled by `s` (and turned by `deg`) about a point given as a share of the frame. */
function about(c: Ctx, src: Src, W: number, H: number, s: number, cx = 0.5, cy = 0.5, deg = 0, tx = 0, ty = 0, alpha = 1, filter = 'none') {
  c.save();
  c.globalAlpha = alpha;
  c.filter = filter;
  c.translate(cx * W + tx, cy * H + ty);
  c.rotate((deg * Math.PI) / 180);
  c.scale(s, s);
  c.translate(-cx * W, -cy * H);
  c.drawImage(src, 0, 0, W, H);
  c.restore();
}

/** The average of several draws: each later one at 1/(i+1) keeps a running mean. */
function average(c: Ctx, n: number, draw: (k: Ctx, i: number) => void) {
  for (let i = 0; i < n; i++) {
    c.save();
    c.globalAlpha = 1 / (i + 1);
    draw(c, i);
    c.restore();
  }
}

/** Blur done at a quarter size, as the original does: much cheaper, and looks the same. */
function softened(key: string, src: Src, W: number, H: number, radius: number, filter = '') {
  const w = Math.max(1, Math.round(W / 4));
  const h = Math.max(1, Math.round(H / 4));
  const k = scratch(key, w, h);
  k.filter = `${radius > 0.5 ? `blur(${radius / 4}px)` : ''} ${filter}`.trim() || 'none';
  k.drawImage(src, 0, 0, w, h);
  return k.canvas;
}

/** Motion blur along (dx, dy) pixels, from evenly spread copies. */
function smeared(key: string, src: Src, W: number, H: number, dx: number, dy: number) {
  const k = scratch(key, W, H);
  const n = Math.min(9, Math.max(1, Math.round(Math.hypot(dx, dy) / 6)));
  if (n === 1) {
    k.drawImage(src, 0, 0, W, H);
    return k.canvas;
  }
  average(k, n, (c, i) => {
    const f = i / (n - 1) - 0.5;
    c.drawImage(src, f * dx, f * dy, W, H);
  });
  return k.canvas;
}

/** Red one way, blue the other: the colour split of a glitch or a hit. */
function chroma(c: Ctx, src: Src, W: number, H: number, px: number) {
  if (Math.abs(px) < 1) return paint(c, src, W, H);
  const parts: [string, string, number][] = [['chR', '#f00', px], ['chG', '#0f0', 0], ['chB', '#00f', -px]];
  c.save();
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'lighter';
  for (const [key, color, dx] of parts) {
    const k = scratch(key, W, H);
    k.drawImage(src, 0, 0, W, H);
    k.globalCompositeOperation = 'multiply';
    k.fillStyle = color;
    k.fillRect(0, 0, W, H);
    c.drawImage(k.canvas, dx, 0, W, H);
  }
  c.restore();
}

/** A map from 0 to 1 that wanders smoothly, the size of `w` × `h`, the same for the same seed. */
function smoothNoise(w: number, h: number, cells: number, seed: number) {
  const r = seeded(seed);
  const cw = cells;
  const ch = Math.max(2, Math.round((h / w) * cells));
  const grid = Array.from({ length: (cw + 1) * (ch + 1) }, r);
  const out = new Float32Array(w * h);
  let lo = Infinity;
  let hi = -Infinity;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const gx = (x / (w - 1)) * cw;
      const gy = (y / (h - 1)) * ch;
      const x0 = Math.min(cw - 1, Math.floor(gx));
      const y0 = Math.min(ch - 1, Math.floor(gy));
      const fx = gx - x0;
      const fy = gy - y0;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const at = (i: number, j: number) => grid[j * (cw + 1) + i];
      const v = (at(x0, y0) * (1 - sx) + at(x0 + 1, y0) * sx) * (1 - sy) + (at(x0, y0 + 1) * (1 - sx) + at(x0 + 1, y0 + 1) * sx) * sy;
      out[y * w + x] = v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / Math.max(1e-6, hi - lo);
  return out;
}

/** Maps worked out per pixel are worked out at this size, then drawn smoothly over the frame. */
const MAP_W = 108;
const maps = new Map<string, Float32Array>();
function mapOf(key: string, h: number, make: () => Float32Array) {
  const k = `${key}:${h}`;
  let m = maps.get(k);
  if (!m) maps.set(k, (m = make()));
  return m;
}

/** Fills a small canvas from a per-pixel function giving [r, g, b, a] and draws it over the frame. */
function overlay(c: Ctx, key: string, W: number, H: number, fn: (i: number, x: number, y: number, px: Uint8ClampedArray, o: number) => void, op: GlobalCompositeOperation = 'source-over') {
  const w = MAP_W;
  const h = Math.round((MAP_W * H) / W);
  const k = scratch(key, w, h);
  const img = k.createImageData(w, h);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) fn(i, x, y, img.data, i * 4);
  k.putImageData(img, 0, 0);
  c.save();
  c.globalCompositeOperation = op;
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(k.canvas, 0, 0, W, H);
  c.restore();
}

/* ---------- The effects ---------- */

interface Frame {
  c: Ctx;
  /** What was on screen before: black, or the video itself for an effect that plays on it. */
  a: Src;
  /** The video. */
  b: Src;
  p: number;
  W: number;
  H: number;
  /** The speaker, white where they are, when the effect needs them. */
  person: Src | null;
  /** Changes every frame, but is the same for the same frame. */
  r: () => number;
  /** A preview pixel: sizes in the original are for a 540-wide frame. */
  u: number;
}

const EFFECTS: Record<StartFxId, (f: Frame) => void> = {
  'film-burn': ({ c, a, b, p, W, H }) => {
    const k = bump(p) ** 0.7;
    paint(c, p < 0.5 ? a : b, W, H, 1, `brightness(${1 + 0.18 * k})`);
    const h = Math.round((MAP_W * H) / W);
    const burn = mapOf('burn', h, () => smoothNoise(MAP_W, h, 6, 11));
    overlay(c, 'burnMap', W, H, (i, x, _y, px, o) => {
      const sweep = (x / (MAP_W - 1)) * 0.6 + burn[i] * 0.7 - (p * 1.6 - 0.3);
      const al = clamp(1 - Math.abs(sweep) * 3) * k + k * 0.35;
      const core = clamp(al - 0.6) * 1.5;
      // Orange light, with a hot near-white core.
      px[o] = 255;
      px[o + 1] = 140 + 90 * clamp(core);
      px[o + 2] = 40 + 120 * clamp(core);
      px[o + 3] = clamp(al * 0.85 + core * 0.5) * 255;
    }, 'lighter');
  },

  'camera-flash': ({ c, a, b, p, W, H }) => {
    const k = p < 0.5 ? easeIn(p / 0.5) : 1 - easeOut((p - 0.5) / 0.5);
    paint(c, p < 0.5 ? a : b, W, H, 1, `brightness(${1 + 0.2 * k})`);
    flat(c, '#fff', W, H, k ** 1.2);
  },

  'whip-pan': ({ c, a, b, p, W, H }) => {
    const off = easeIO(p) * W;
    const k = scratch('whip', W, H);
    k.fillStyle = '#000';
    k.fillRect(0, 0, W, H);
    k.drawImage(a, -off, 0, W, H);
    k.drawImage(b, W - off, 0, W, H);
    const speed = Math.sin(Math.PI * clamp(p));
    paint(c, smeared('whipBlur', k.canvas, W, H, speed * W * 0.35, 0), W, H);
  },

  'glitch-mask': ({ c, a, b, p, W, H, r, u }) => {
    // The bands are the same for the whole effect; their jitter changes every frame.
    const fixed = seeded(7);
    const ys = [...new Set([0, ...Array.from({ length: 22 }, () => Math.floor(fixed() * H)).sort((x, y) => x - y), H])];
    const blocks = ys.slice(0, -1).map((y0, i) => ({ y0, y1: ys[i + 1], thr: fixed() * 0.6 + 0.2, sgn: fixed() < 0.5 ? -1 : 1 }));
    const jitter = bump(p, 0.5, 0.45);
    const k = scratch('glitch', W, H);
    for (const { y0, y1, thr, sgn } of blocks) {
      const src = p > thr ? b : a;
      const near = clamp(1 - Math.abs(p - thr) / 0.12);
      const dx = (r() - 0.5) * W * 0.25 * near * jitter;
      k.save();
      k.beginPath();
      k.rect(0, y0, W, y1 - y0);
      k.clip();
      if (near > 0.2) {
        const band = scratch('glitchBand', W, H);
        band.drawImage(src, dx, 0, W, H);
        band.drawImage(src, dx - Math.sign(dx || 1) * W, 0, W, H);
        chroma(k, band.canvas, W, H, 10 * near * sgn * u);
      } else {
        k.drawImage(src, dx, 0, W, H);
        if (dx) k.drawImage(src, dx - Math.sign(dx) * W, 0, W, H);
      }
      k.restore();
    }
    paint(c, k.canvas, W, H, 1, p > 0.35 && p < 0.65 && r() < 0.35 ? 'brightness(1.3)' : 'none');
  },

  'teleport-flash': ({ c, a, b, p, W, H, u }) => {
    if (p < 0.45) {
      const k = easeIn(p / 0.45);
      c.fillStyle = '#000';
      c.fillRect(0, 0, W, H);
      about(c, a, W, H, 1 + 0.06 * k);
      return flat(c, '#fff', W, H, k * 0.9);
    }
    const q = (p - 0.45) / 0.55;
    const k = scratch('teleport', W, H);
    about(k, b, W, H, 1.18 - 0.18 * easeOut(q));
    const glow = softened('teleportGlow', k.canvas, W, H, (30 * (1 - q) + 4) * u, 'brightness(1.6) contrast(2.2)');
    paint(k, glow, W, H, 1.2 * (1 - q), 'none', 'lighter');
    chroma(c, k.canvas, W, H, 14 * (1 - q) * u);
    flat(c, '#fff', W, H, (1 - easeOut(q)) * 0.85);
  },

  'grid-tiles': ({ c, a, b, p, W, H }) => {
    if (p > 0.95) return paint(c, b, W, H);
    const cols = 3;
    const rows = 5;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    paint(c, a, W, H, 1, `brightness(${1 - 0.5 * clamp(p * 2)})`);
    const tw = W / cols;
    const th = H / rows;
    const n = cols + rows - 2;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const q = easeOut((p - ((row + col) / n) * 0.55) / 0.45);
        if (q <= 0) continue;
        const s = 0.3 + 0.7 * q;
        const x0 = col * tw;
        const y0 = row * th;
        c.save();
        c.globalAlpha = Math.min(1, q * 1.5);
        c.beginPath();
        c.rect(x0 + (tw * (1 - s)) / 2, y0 + (th * (1 - s)) / 2, tw * s, th * s);
        c.clip();
        // The tile's own part of the picture, shrunk into its square.
        c.translate(x0 + tw / 2, y0 + th / 2);
        c.scale(s, s);
        c.translate(-(x0 + tw / 2), -(y0 + th / 2));
        c.drawImage(b, 0, 0, W, H);
        c.restore();
      }
  },

  'light-sweep': ({ c, a, b, p, W, H }) => {
    // The beam runs along lines of equal (x/W·0.8 + y/H·0.35) / 1.15, from 0 at the top left to 1 at the bottom right.
    const gx = 0.8 / W / 1.15;
    const gy = 0.35 / H / 1.15;
    const g2 = gx * gx + gy * gy;
    const at = (d: number): [number, number] => [(gx / g2) * d, (gy / g2) * d];
    const [x0, y0] = at(-0.6);
    const [x1, y1] = at(1.6);
    const stop = (d: number) => clamp((d + 0.6) / 2.2);
    const pos = -0.15 + easeIO(p) * 1.3;
    const k = bump(p, 0.5, 0.55);

    paint(c, a, W, H);
    const reveal = scratch('sweep', W, H);
    reveal.drawImage(b, 0, 0, W, H);
    const m = reveal.createLinearGradient(x0, y0, x1, y1);
    m.addColorStop(stop(pos - 0.03), 'rgba(0,0,0,1)');
    m.addColorStop(stop(pos + 0.03), 'rgba(0,0,0,0)');
    reveal.globalCompositeOperation = 'destination-in';
    reveal.fillStyle = m;
    reveal.fillRect(0, 0, W, H);
    paint(c, reveal.canvas, W, H);

    const glow = (width: number, color: string, peak: number) => {
      const g = c.createLinearGradient(x0, y0, x1, y1);
      for (const t of [-2, -1.5, -1, -0.5, 0, 0.5, 1, 1.5, 2]) g.addColorStop(stop(pos + t * width), `rgba(${color},${(Math.exp(-(t * t)) * peak).toFixed(3)})`);
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.restore();
    };
    glow(0.14, '130,200,255', 0.45 * k);
    glow(0.035, '255,255,255', 0.6 + 0.4 * k);
  },

  'pixel-dissolve': ({ c, a, b, p, W, H }) => {
    const base = p < 0.5 ? a : b;
    const cell = 2 + bump(p) ** 1.5 * (W / 9);
    if (cell <= 2.5) return paint(c, base, W, H);
    const k = scratch('pixels', Math.max(1, Math.round(W / cell)), Math.max(1, Math.round(H / cell)));
    k.drawImage(base, 0, 0, k.canvas.width, k.canvas.height);
    c.save();
    c.imageSmoothingEnabled = false;
    c.drawImage(k.canvas, 0, 0, W, H);
    c.restore();
  },

  'lights-on': ({ c, a, b, p, W, H, u }) => {
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    if (p < 0.35) return paint(c, a, W, H, 1, `brightness(${1 - easeIn(p / 0.35)})`);
    const q = (p - 0.35) / 0.65;
    const flick = [0, 0.15, 0, 0.05, 0.6, 0.1, 0.8, 0.3, 1, 1, 1, 1];
    let lvl = q < 0.75 ? flick[Math.min(flick.length - 1, Math.floor(q * flick.length))] : 1;
    lvl = q < 0.9 ? lvl * easeOut(q / 0.9) : 1;
    paint(c, b, W, H, 1, `brightness(${lvl})`);
    paint(c, softened('lightsGlow', b, W, H, 22 * u, 'brightness(1.4) contrast(2.4)'), W, H, 0.6 * bump(q, 0.55, 0.45), 'none', 'lighter');
  },

  fisheye: ({ c, a, b, p, W, H, u }) => {
    const k = bump(p) ** 1.3 * 0.9;
    const base = p < 0.5 ? a : b;
    const zoom = 1 + 0.35 * bump(p);
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    about(c, base, W, H, zoom, 0.5, 0.5, 0, 0, 0, 1, k > 0.5 ? `blur(${k * 3 * u}px)` : 'none');
    if (k < 0.02) return;
    // The bulge: the middle magnified more than the edges, fading out towards the corners.
    const bulge = scratch('bulge', W, H);
    about(bulge, base, W, H, zoom * (1 + k * 0.45));
    const g = bulge.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) * 0.42);
    g.addColorStop(0, 'rgba(0,0,0,1)');
    g.addColorStop(0.55, 'rgba(0,0,0,0.8)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    bulge.globalCompositeOperation = 'destination-in';
    bulge.fillStyle = g;
    bulge.fillRect(0, 0, W, H);
    paint(c, bulge.canvas, W, H);
  },

  'zoom-punch': ({ c, a, b, p, W, H }) => {
    const [cx, cy] = [0.5, 0.42];
    const first = p < 0.5;
    const q = first ? easeIn(p / 0.5) : 1 - easeOut((p - 0.5) / 0.5);
    const src = first ? a : b;
    const s0 = 1 + 0.7 * q;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    if (q < 0.05) return about(c, src, W, H, s0, cx, cy);
    average(c, 5, (k, i) => about(k, src, W, H, s0 * (1 + 0.06 * q * i), cx, cy, 0, 0, 0, k.globalAlpha));
  },

  'invert-flash': ({ c, a, b, p, W, H }) => {
    const seq: [number, 'a' | 'ai' | 'bi' | 'bw' | 'b'][] = [[0.38, 'a'], [0.44, 'ai'], [0.5, 'bi'], [0.56, 'bw'], [0.62, 'bi'], [1.01, 'b']];
    const kind = seq.find(([t]) => p < t)?.[1] ?? 'b';
    if (kind === 'a') return paint(c, a, W, H);
    if (kind === 'b') return paint(c, b, W, H);
    if (kind === 'bw') return paint(c, b, W, H, 1, 'grayscale(1) contrast(1.4) brightness(0.9)');
    // Black, inverted, is white: the negative frame of a reveal from black flashes.
    paint(c, kind === 'ai' ? a : b, W, H, 1, 'invert(1)');
  },

  'stripe-wipe': ({ c, a, b, p, W, H }) => {
    const n = 7;
    const sw = Math.ceil(W / n);
    paint(c, a, W, H);
    for (let i = 0; i < n; i++) {
      const q = easeIO((p - (i / n) * 0.45) / 0.55);
      if (q <= 0) continue;
      const hh = H * q;
      c.save();
      c.beginPath();
      c.rect(i * sw, i % 2 === 0 ? 0 : H - hh, Math.min(sw, W - i * sw), hh);
      c.clip();
      c.drawImage(b, 0, 0, W, H);
      c.restore();
    }
  },

  'spin-blur': ({ c, a, b, p, W, H }) => {
    const first = p < 0.5;
    const q = first ? easeIn(p / 0.5) : 1 - easeOut((p - 0.5) / 0.5);
    const src = first ? a : b;
    const ang = (first ? 180 : -180) * q;
    // A little extra zoom keeps the corners covered while it turns.
    const s = 1 + 0.35 * q + 0.5 * Math.min(1, q * 2) * (W !== H ? Math.abs(Math.sin((ang * Math.PI) / 180)) : 0);
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    if (q < 0.05) return about(c, src, W, H, s, 0.5, 0.5, ang);
    average(c, 5, (k, i) => about(k, src, W, H, s, 0.5, 0.5, ang + (i - 2.5) * 6 * q, 0, 0, k.globalAlpha));
  },

  'impact-shake': ({ c, a, b, p, W, H, r, u }) => {
    const cut = 0.3;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    if (p < cut) return about(c, a, W, H, 1 + 0.05 * easeIn(p / cut));
    const q = (p - cut) / (1 - cut);
    const amp = (1 - easeOut(q)) * W * 0.045;
    const k = scratch('impact', W, H);
    k.fillStyle = '#000';
    k.fillRect(0, 0, W, H);
    about(k, b, W, H, 1.1 - 0.1 * easeOut(q), 0.5, 0.5, (r() - 0.5) * 4 * (1 - q), (r() - 0.5) * 2 * amp, (r() - 0.5) * 2 * amp, 1, q < 0.08 ? 'brightness(1.7)' : 'none');
    chroma(c, k.canvas, W, H, 12 * (1 - q) * u);
  },

  'iris-circle': ({ c, a, b, p, W, H }) => {
    const [cx, cy] = [0.5 * W, 0.4 * H];
    const far = Math.max(Math.hypot(cx, cy), Math.hypot(W - cx, cy), Math.hypot(cx, H - cy), Math.hypot(W - cx, H - cy));
    const rad = easeIO(p) * 1.05 * far;
    paint(c, a, W, H);
    if (rad > 1) {
      const k = scratch('iris', W, H);
      k.drawImage(b, 0, 0, W, H);
      const soft = 0.025 * far;
      const g = k.createRadialGradient(cx, cy, Math.max(0, rad - soft / 2), cx, cy, rad + soft / 2);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      k.globalCompositeOperation = 'destination-in';
      k.fillStyle = g;
      k.fillRect(0, 0, W, H);
      paint(c, k.canvas, W, H);
    }
    // The light ring on the edge.
    const ring = bump(p) * 0.9;
    if (ring > 0.01) {
      const wid = 0.012 * far * 2.5;
      const g = c.createRadialGradient(cx, cy, Math.max(0, rad - wid), cx, cy, rad + wid);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, `rgba(255,255,255,${ring})`);
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.save();
      c.globalCompositeOperation = 'lighter';
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
      c.restore();
    }
  },

  'ink-dissolve': ({ c, a, b, p, W, H }) => {
    const h = Math.round((MAP_W * H) / W);
    const ink = mapOf('ink', h, () => {
      const n1 = smoothNoise(MAP_W, h, 5, 21);
      const n2 = smoothNoise(MAP_W, h, 22, 22);
      return n1.map((v, i) => v * 0.7 + n2[i] * 0.3);
    });
    const t = easeIO(p) * 1.2 - 0.1;
    paint(c, a, W, H);
    const k = scratch('inkB', W, H);
    k.drawImage(b, 0, 0, W, H);
    // Where the ink has reached, the video shows; its edge is dark.
    overlay(k, 'inkMask', W, H, (i, _x, _y, px, o) => {
      px[o + 3] = clamp(-(ink[i] - t) / 0.04 + 0.5) * 255;
    }, 'destination-in');
    paint(c, k.canvas, W, H);
    overlay(c, 'inkEdge', W, H, (i, _x, _y, px, o) => {
      px[o + 3] = Math.exp(-(((ink[i] - t) / 0.03) ** 2)) * 0.75 * 255;
    });
  },

  'smooth-push': ({ c, a, b, p, W, H }) => {
    const off = easeIO(p) * H;
    const k = scratch('push', W, H);
    k.fillStyle = '#000';
    k.fillRect(0, 0, W, H);
    k.drawImage(a, 0, -off, W, H);
    k.drawImage(b, 0, H - off, W, H);
    const speed = Math.sin(Math.PI * clamp(p));
    paint(c, smeared('pushBlur', k.canvas, W, H, 0, speed * H * 0.12), W, H);
  },

  'vhs-tear': ({ c, a, b, p, W, H, r, u }) => {
    const base = p < 0.5 ? a : b;
    const k = bump(p, 0.5, 0.45);
    if (k < 0.02) return paint(c, base, W, H);
    const torn = scratch('vhs', W, H);
    const phase = r() * 10;
    const band = ((p * 3) % 1) * H;
    const strip = Math.max(2, Math.round(8 * u));
    for (let y = 0; y < H; y += strip) {
      let dx = (Math.sin((y / H) * 18 + phase) * 0.5 + (r() - 0.5) * 0.3) * W * 0.08 * k;
      if (Math.abs(y - band) < 40 * u) dx += W * 0.15 * k;
      torn.drawImage(base, 0, y, W, strip, dx, y, W, strip);
      torn.drawImage(base, 0, y, W, strip, dx - Math.sign(dx || 1) * W, y, W, strip);
    }
    chroma(c, torn.canvas, W, H, 8 * k * u);
    // Scanlines, then grain.
    c.save();
    c.fillStyle = `rgba(0,0,0,${0.35 * k})`;
    for (let y = 0; y < H; y += 3 * u) c.fillRect(0, y, W, Math.max(1, u));
    c.restore();
    const g = scratch('vhsGrain', Math.round(W / 4), Math.round(H / 4));
    const img = g.createImageData(g.canvas.width, g.canvas.height);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = r() * 35 * k;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    c.save();
    c.imageSmoothingEnabled = false;
    c.globalCompositeOperation = 'lighter';
    c.drawImage(g.canvas, 0, 0, W, H);
    c.restore();
  },

  'lens-blur': ({ c, a, b, p, W, H, u }) => {
    const k = bump(p);
    const m = easeIO(clamp((p - 0.3) / 0.4));
    const mixed = scratch('lens', W, H);
    mixed.drawImage(a, 0, 0, W, H);
    mixed.globalAlpha = m;
    mixed.drawImage(b, 0, 0, W, H);
    const soft = k > 0.02 ? softened('lensSoft', mixed.canvas, W, H, k * 540 * 0.045 * u) : mixed.canvas;
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    about(c, soft, W, H, 1 + 0.04 * k);
    if (k > 0.2) paint(c, softened('lensGlow', soft, W, H, 20 * u, 'brightness(1.5) contrast(2.6)'), W, H, 0.5 * k, 'none', 'lighter');
  },

  'subject-flash': ({ c, b, p, W, H, person }) => {
    let k = Math.min(clamp(p / 0.16), clamp((1 - p) / 0.32));
    k = easeOut(k);
    if (k < 0.01) return paint(c, b, W, H);
    const zoom = 1 + 0.035 * k;
    // Without the model, a soft oval where a speaker usually is stands in for them.
    let mask: Src | null = person;
    if (!mask) {
      const o = scratch('flashOval', W, H);
      const g = o.createRadialGradient(W / 2, H * 0.55, 0, W / 2, H * 0.55, W * 0.45);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.7, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      o.fillStyle = g;
      o.fillRect(0, 0, W, H);
      mask = o.canvas;
    }
    // The room: darker, and smeared sideways.
    const zoomed = scratch('flashZoom', W, H);
    about(zoomed, b, W, H, zoom);
    c.fillStyle = '#000';
    c.fillRect(0, 0, W, H);
    paint(c, smeared('flashBg', zoomed.canvas, W, H, W * 0.09 * k, 0), W, H, 1, `brightness(${1 - 0.72 * k})`);
    // The person: near white, keeping a little of their own shading.
    const subject = scratch('flashSubject', W, H);
    subject.drawImage(zoomed.canvas, 0, 0, W, H);
    subject.filter = 'none';
    subject.globalAlpha = 0.85;
    subject.fillStyle = '#fff';
    subject.fillRect(0, 0, W, H);
    subject.globalAlpha = 1;
    subject.globalCompositeOperation = 'destination-in';
    about(subject, mask, W, H, zoom);
    paint(c, subject.canvas, W, H, k);
    // The glow around them.
    const halo = scratch('flashHalo', W, H);
    about(halo, mask, W, H, zoom);
    halo.globalCompositeOperation = 'source-in';
    halo.fillStyle = 'rgb(240,248,255)';
    halo.fillRect(0, 0, W, H);
    paint(c, softened('flashGlow1', halo.canvas, W, H, W * 0.012 * 4), W, H, 0.9 * k, 'none', 'lighter');
    paint(c, softened('flashGlow2', halo.canvas, W, H, W * 0.04 * 4), W, H, 0.55 * k, 'none', 'lighter');
    // The camera-flash frame, on the hit.
    if (p > 0.26 && p < 0.33) flat(c, '#fff', W, H, 0.65);
  },
};

let black: HTMLCanvasElement | null = null;
function blackFrame(W: number, H: number) {
  black ??= document.createElement('canvas');
  if (black.width !== W || black.height !== H) {
    black.width = W;
    black.height = H;
    const k = black.getContext('2d')!;
    k.fillStyle = '#000';
    k.fillRect(0, 0, W, H);
  }
  return black;
}

/**
 * Draws the opening effect over `c` at `t` seconds into the reel, from `shot` (the video as it
 * would look, W × H). True if it drew anything: past the effect's end it doesn't.
 */
export function drawStartFx(c: Ctx, id: StartFxId, shot: Src, t: number, W: number, H: number, person: Src | null = null) {
  const fx = fxOf(id);
  if (!fx || t < 0 || t >= fx.dur) return false;
  const p = clamp(t / fx.dur);
  const inPlace = NEEDS_PERSON.includes(id);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.filter = 'none';
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, H);
  EFFECTS[id]({ c, a: inPlace ? shot : blackFrame(W, H), b: shot, p, W, H, person, r: seeded(1000 + Math.round(p * 600)), u: W / 540 });
  c.restore();
  return true;
}

/* ---------- Sounds, made the way the originals are ---------- */

const SR = 48000;
/** Where the hit sits in each sound buffer, in seconds: room for what leads up to it. */
const PEAK = 0.5;

function biquad(x: Float32Array, type: 'lowpass' | 'highpass', freq: number) {
  const w = (2 * Math.PI * Math.min(freq, SR * 0.45)) / SR;
  const alpha = Math.sin(w) / (2 * Math.SQRT1_2);
  const cos = Math.cos(w);
  const [b0, b1, b2] = type === 'lowpass' ? [(1 - cos) / 2, 1 - cos, (1 - cos) / 2] : [(1 + cos) / 2, -(1 + cos), (1 + cos) / 2];
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  const y = new Float32Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x[i];
    y2 = y1;
    y1 = v;
    y[i] = v;
  }
  return y;
}

/** Noise between `lo` and `hi` Hz, at full scale. */
function bandNoise(n: number, lo: number, hi: number, r: () => number) {
  let x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = Math.sqrt(-2 * Math.log(r() || 1e-9)) * Math.cos(2 * Math.PI * r());
  for (let k = 0; k < 2; k++) x = biquad(biquad(x, 'highpass', lo), 'lowpass', hi);
  let peak = 1e-6;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  for (let i = 0; i < n; i++) x[i] /= peak;
  return x;
}

const envelope = (n: number, att: number, rel: number) => {
  const e = new Float32Array(n).fill(1);
  const a = Math.min(n, Math.round(att * SR));
  const r = Math.min(n, Math.round(rel * SR));
  for (let i = 0; i < a; i++) e[i] = (i / a) ** 2;
  for (let i = 0; i < r; i++) e[n - r + i] *= (1 - i / r) ** 2;
  return e;
};

const tone = (n: number, fn: (t: number) => number) => Float32Array.from({ length: n }, (_, i) => fn(i / SR));

function makeSound(kind: Sound, dur: number) {
  const r = seeded(3);
  const n = Math.round(SR * (PEAK + Math.max(dur, 0.3) + 0.6));
  const out = new Float32Array(n);
  const pk = Math.round(PEAK * SR);
  const put = (sig: Float32Array, at: number, gain = 1) => {
    for (let i = 0; i < sig.length; i++) {
      const j = at + i;
      if (j >= 0 && j < n) out[j] += sig[i] * gain;
    }
  };
  const sinEnv = (L: number, pow: number) => tone(L, (t) => clamp(Math.sin((Math.PI * t * SR) / L)) ** pow);

  if (kind === 'whoosh' || kind === 'whoosh-hit' || kind === 'riser-hit') {
    const L = Math.round(SR * (dur * 0.9 + 0.15));
    const s = bandNoise(L, 300, 6000, r);
    const e = sinEnv(L, 2.2);
    const lift = sinEnv(L, 1);
    put(s.map((v, i) => v * e[i] * (0.4 + 0.6 * lift[i])), pk - Math.floor(L / 2), 0.55);
  }
  if (kind === 'hit' || kind === 'whoosh-hit' || kind === 'riser-hit') {
    const L = Math.round(SR * 0.45);
    let phase = 0;
    const thump = tone(L, (t) => {
      phase += (2 * Math.PI * (55 + 90 * Math.exp(-t * 25))) / SR;
      return Math.sin(phase) * Math.exp(-t * 9);
    });
    const crack = bandNoise(L, 1500, 9000, r).map((v, i) => v * Math.exp((-i / SR) * 60) * 0.5);
    put(thump.map((v, i) => v * 0.9 + crack[i]), pk);
  }
  if (kind === 'flash-hit') {
    // The flash lands at 30% of the effect; this buffer's peak is the effect's hit.
    const L = Math.round(SR * 0.5);
    let phase = 0;
    put(tone(L, (t) => {
      phase += (2 * Math.PI * (50 + 110 * Math.exp(-t * 30))) / SR;
      return Math.sin(phase) * Math.exp(-t * 8);
    }), pk, 0.9);
    const Lr = Math.round(SR * dur * 0.3);
    put(bandNoise(Lr, 2000, 12000, r).map((v, i) => v * (i / Lr) ** 2), pk - Lr, 0.35);
    const L2 = Math.round(SR * 0.1);
    put(bandNoise(L2, 3000, 14000, r).map((v, i) => v * Math.exp((-i / SR) * 80)), pk, 0.6);
    put(tone(Math.round(SR * 0.9), (t) => Math.sin(2 * Math.PI * 2900 * t) * Math.exp(-t * 4)), pk, 0.06);
  }
  if (kind === 'shutter') {
    const L = Math.round(SR * 0.12);
    const click = bandNoise(L, 2000, 12000, r).map((v, i) => v * Math.exp((-i / SR) * 90));
    put(click, pk - Math.round(0.02 * SR), 0.7);
    put(click, pk + Math.round(0.05 * SR), 0.5);
    put(tone(Math.round(SR * 0.6), (t) => Math.sin(2 * Math.PI * 3200 * t) * Math.exp(-t * 8)), pk, 0.05);
  }
  if (kind === 'glitch' || kind === 'static') {
    const L = Math.round(SR * dur);
    let s = bandNoise(L, 800, 10000, r);
    const gates = Array.from({ length: Math.floor(L / 800) + 1 }, () => (r() > 0.45 ? 1 : 0));
    if (kind === 'glitch') s = s.map((v) => Math.round(v * 6) / 6);
    const e = envelope(L, 0.01, 0.05);
    put(s.map((v, i) => v * gates[Math.floor(i / 800)] * e[i]), pk - Math.floor(L / 2), 0.45);
  }
  if (kind === 'ticks') {
    for (let i = 0; i < 8; i++)
      put(tone(Math.round(SR * 0.05), (t) => Math.sin(2 * Math.PI * (1800 + i * 120) * t) * Math.exp(-t * 120)), pk - Math.round(dur * 0.4 * SR) + Math.round(((i * dur * 0.8) / 8) * SR), 0.35);
  }
  if (kind === 'shimmer') {
    const L = Math.round(SR * (dur + 0.3));
    const phases = [1320, 1760, 2217, 2640].map((f) => [f, r() * 6]);
    const e = envelope(L, dur * 0.5, 0.3);
    const hiss = bandNoise(L, 4000, 12000, r);
    put(tone(L, (t) => phases.reduce((s, [f, ph]) => s + Math.sin(2 * Math.PI * f * t + ph), 0) / 4).map((v, i) => (v * 0.18 + hiss[i] * 0.12) * e[i]), pk - Math.round(dur * 0.5 * SR));
  }
  if (kind === 'switch') {
    const L = Math.round(SR * 0.08);
    const noise = bandNoise(L, 2000, 8000, r);
    put(tone(L, (t) => Math.sin(2 * Math.PI * 900 * t) * Math.exp(-t * 80)).map((v, i) => v + noise[i] * Math.exp((-i / SR) * 120) * 0.4), pk, 0.6);
    const L2 = Math.round(SR * 0.5);
    const e = envelope(L2, 0.02, 0.3);
    put(tone(L2, (t) => Math.sin(2 * Math.PI * 100 * t) * 0.06).map((v, i) => v * e[i]), pk);
  }
  if (kind === 'pop') {
    let phase = 0;
    put(tone(Math.round(SR * 0.2), (t) => {
      phase += (2 * Math.PI * (300 + 600 * Math.exp(-t * 30))) / SR;
      return Math.sin(phase) * Math.exp(-t * 25);
    }), pk - Math.round(dur * 0.4 * SR), 0.5);
  }
  if (kind === 'soft') {
    const L = Math.round(SR * (dur + 0.2));
    const e = sinEnv(L, 2);
    put(bandNoise(L, 200, 3000, r).map((v, i) => v * e[i]), pk - Math.floor(L / 2), 0.22);
  }
  for (let i = 0; i < n; i++) out[i] = clamp(out[i], -1, 1);
  return out;
}

const sounds = new Map<StartFxId, AudioBuffer>();
/** The effect's sound, and when to start it, in reel seconds: so its hit lands on the effect's. */
export function fxSound(id: StartFxId): { buffer: AudioBuffer; at: number } | null {
  const fx = fxOf(id);
  if (!fx) return null;
  let buffer = sounds.get(id);
  if (!buffer) {
    const data = makeSound(fx.sound, fx.dur);
    buffer = new AudioBuffer({ numberOfChannels: 1, length: data.length, sampleRate: SR });
    buffer.copyToChannel(data, 0);
    sounds.set(id, buffer);
  }
  return { buffer, at: fx.dur * cutOf(id) - PEAK };
}

/** How loud the effect's sound plays, against the rest of the mix. */
export const LEVEL = 0.8;
