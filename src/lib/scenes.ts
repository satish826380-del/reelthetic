/**
 * The moving pictures beside the sign-in button. Each scene is a small animation
 * drawn to a canvas, so no video has to load.
 */
export type SceneId = 'night' | 'dawn';

type Ctx = CanvasRenderingContext2D;
type Draw = (c: Ctx, t: number, w: number, h: number) => void;

const rand = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};
const mod = (a: number, n: number) => ((a % n) + n) % n;

/** A ridge of hills: a few slow waves added up, so it never repeats across the picture. */
function ridge(c: Ctx, w: number, h: number, base: number, tall: number, seed: number, shift: number, fill: string | CanvasGradient) {
  const u = Math.max(w, h * 0.9);
  c.beginPath();
  c.moveTo(0, base);
  for (let x = 0; x <= w + 4; x += 4) {
    const k = (x + shift) / u;
    const wave = 0.5 + 0.28 * Math.sin(k * 5.1 + seed) + 0.15 * Math.sin(k * 11.7 + seed * 2.3) + 0.05 * Math.sin(k * 27 + seed * 4.1) + 0.02 * Math.sin(k * 61 + seed);
    c.lineTo(x, base - wave * tall);
  }
  c.lineTo(w, base);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
}

/** The colours of one time of day. `rgb` values are used with several strengths. */
interface Light {
  air: [string, number][];
  water: [string, number][];
  /** Top and bottom of the sun or moon, and its size against the picture. */
  face: [string, string];
  size: number;
  halo: [string, string, string];
  cloud: string;
  cloudiness: number;
  /** Far, middle and near hills. */
  hills: [string, string, string];
  glint: string;
  /** How many stars, how far down the sky they reach, and how bright they are. */
  stars: [number, number, number];
}

const DAWN: Light = {
  air: [['#0A1236', 0], ['#1D3A8F', 0.3], ['#5674CF', 0.56], ['#C99BC4', 0.78], ['#FFB48F', 0.92], ['#FFD9AE', 1]],
  water: [['#E7A79F', 0], ['#8B7FC0', 0.16], ['#2B4AA3', 0.5], ['#0B1740', 1]],
  face: ['#FFF6E2', '#FFC08F'],
  size: 0.125,
  halo: ['rgba(255,226,186,.75)', 'rgba(255,176,140,.34)', 'rgba(255,150,150,0)'],
  cloud: '255,206,204',
  cloudiness: 0.5,
  hills: ['#9A8FCB', '#5A69B4', '#2C4390'],
  glint: '255,222,184',
  stars: [46, 0.42, 0.35],
};

const NIGHT: Light = {
  air: [['#04071A', 0], ['#0A1740', 0.35], ['#173478', 0.68], ['#3A62B4', 0.9], ['#6F95D8', 1]],
  water: [['#4F78C4', 0], ['#25489A', 0.16], ['#0E2258', 0.5], ['#050A20', 1]],
  face: ['#FFFFFF', '#CBDCFF'],
  size: 0.095,
  halo: ['rgba(214,228,255,.6)', 'rgba(130,168,255,.26)', 'rgba(90,130,255,0)'],
  cloud: '176,200,255',
  cloudiness: 0.26,
  hills: ['#33559F', '#1D3777', '#0C1C48'],
  glint: '222,233,255',
  stars: [120, 0.8, 0.5],
};

/** The sun or moon over still water. Fits any shape: everything is placed from the horizon and the light. */
const over = (L: Light): Draw => (c, t, w, h) => {
  const horizon = h * 0.66;
  const u = Math.min(w, h * 1.1);
  const sx = w * 0.7;
  const sy = horizon - u * 0.17 - Math.sin(t * 0.25) * u * 0.008;
  const r = u * L.size;

  const air = c.createLinearGradient(0, 0, 0, horizon);
  L.air.forEach(([v, at]) => air.addColorStop(at, v));
  c.fillStyle = air;
  c.fillRect(0, 0, w, horizon + 1);

  // Stars, fading out toward the light.
  const [many, reach, bright] = L.stars;
  for (let i = 0; i < many; i++) {
    const y = rand(i + 90) * horizon * reach;
    c.fillStyle = `rgba(255,255,255,${(1 - y / (horizon * reach)) * (bright + 0.3 * Math.sin(t * 1.3 + i * 2.1))})`;
    const d = u * (0.0012 + rand(i + 40) * 0.0016);
    c.beginPath();
    c.arc(rand(i) * w, y, d, 0, Math.PI * 2);
    c.fill();
  }

  const halo = c.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 4.2);
  halo.addColorStop(0, L.halo[0]);
  halo.addColorStop(0.25, L.halo[1]);
  halo.addColorStop(1, L.halo[2]);
  c.fillStyle = halo;
  c.fillRect(0, 0, w, horizon + 1);
  const face = c.createLinearGradient(0, sy - r, 0, sy + r);
  face.addColorStop(0, L.face[0]);
  face.addColorStop(1, L.face[1]);
  c.beginPath();
  c.arc(sx, sy, r, 0, Math.PI * 2);
  c.fillStyle = face;
  c.fill();

  // Long thin clouds, lit from below, drifting slowly.
  for (let i = 0; i < 9; i++) {
    const len = u * (0.5 + rand(i + 3) * 0.7);
    const thick = u * (0.007 + rand(i + 8) * 0.013);
    const x = mod(rand(i + 20) * (w + len * 2) + t * u * 0.006 * (1 + rand(i)), w + len * 2) - len;
    const y = horizon * (0.3 + rand(i + 60) * 0.5);
    c.save();
    c.translate(x, y);
    c.scale(1, thick / len);
    const puff = c.createRadialGradient(0, 0, 0, 0, 0, len);
    puff.addColorStop(0, `rgba(${L.cloud},${L.cloudiness})`);
    puff.addColorStop(1, `rgba(${L.cloud},0)`);
    c.fillStyle = puff;
    c.fillRect(-len, -len, len * 2, len * 2);
    c.restore();
  }

  ridge(c, w, h, horizon, u * 0.2, 1.2, t * u * 0.002, L.hills[0]);
  ridge(c, w, h, horizon, u * 0.13, 4.4, t * u * 0.004, L.hills[1]);
  ridge(c, w, h, horizon, u * 0.065, 2.7, t * u * 0.007, L.hills[2]);

  const water = c.createLinearGradient(0, horizon, 0, h);
  L.water.forEach(([v, at]) => water.addColorStop(at, v));
  c.fillStyle = water;
  c.fillRect(0, horizon, w, h - horizon);

  // Ripples, closer together and finer near the horizon. The ones under the sun or moon carry its light.
  c.lineCap = 'round';
  for (let i = 0; i < 34; i++) {
    const d = (i + 1) / 34;
    const y = horizon + (h - horizon) * d * d;
    const sway = Math.sin(t * 1.1 + i * 1.9);
    const wide = r * (0.55 + d * 1.5) * (0.65 + 0.35 * Math.sin(t * 0.8 + i * 2.7));
    c.lineWidth = Math.max(0.7, u * 0.007 * d);
    c.strokeStyle = `rgba(${L.glint},${0.85 - d * 0.55})`;
    c.beginPath();
    c.moveTo(sx - wide + sway * r * 0.18, y);
    c.lineTo(sx + wide + sway * r * 0.18, y);
    c.stroke();
    const far = mod(rand(i + 11) * w + t * u * 0.01 * (0.4 + d), w);
    c.strokeStyle = `rgba(214,220,255,${0.05 + d * 0.13})`;
    c.beginPath();
    c.moveTo(far - u * 0.14 * d, y);
    c.lineTo(far + u * 0.14 * d, y);
    c.stroke();
  }
};

const SCENES: Record<SceneId, Draw> = { night: over(NIGHT), dawn: over(DAWN) };

let grain: HTMLCanvasElement | null = null;
function grainTile() {
  if (grain) return grain;
  grain = document.createElement('canvas');
  grain.width = grain.height = 128;
  const c = grain.getContext('2d')!;
  const img = c.createImageData(128, 128);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 22;
  }
  c.putImageData(img, 0, 0);
  return grain;
}

export function drawScene(c: Ctx, id: SceneId, t: number, w: number, h: number) {
  c.save();
  c.beginPath();
  c.rect(0, 0, w, h);
  c.clip();
  SCENES[id](c, t, w, h);
  if (w > 100) {
    const tile = grainTile();
    const k = Math.floor(t * 18);
    const ox = -Math.floor(rand(k) * 128);
    const oy = -Math.floor(rand(k + 5) * 128);
    for (let x = ox; x < w; x += 128) for (let y = oy; y < h; y += 128) c.drawImage(tile, x, y);
  }
  c.restore();
}
