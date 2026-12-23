/**
 * The moving pictures beside the sign-in button. Each scene is a small black-and-white animation
 * drawn to a canvas, so no video has to load.
 */
export type SceneId = 'skyline' | 'tunnel';

type Ctx = CanvasRenderingContext2D;
type Draw = (c: Ctx, t: number, w: number, h: number) => void;

const g = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`;
const rand = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};
const mod = (a: number, n: number) => ((a % n) + n) % n;

function sky(c: Ctx, w: number, h: number, stops: number[]) {
  const grad = c.createLinearGradient(0, 0, 0, h);
  stops.forEach((v, i) => grad.addColorStop(i / (stops.length - 1), g(v)));
  c.fillStyle = grad;
  c.fillRect(0, 0, w, h);
}

function glow(c: Ctx, x: number, y: number, r: number, v: number, a: number) {
  const grad = c.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, g(v, a));
  grad.addColorStop(1, g(v, 0));
  c.fillStyle = grad;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}

function disc(c: Ctx, x: number, y: number, r: number, fill: string) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

const skyline: Draw = (c, t, w, h) => {
  const u = Math.min(w, h);
  sky(c, w, h, [14, 34, 92, 168]);
  const mx = w * 0.68;
  const my = h * (0.3 - t * 0.004);
  glow(c, mx, my, u * 0.6, 255, 0.35);
  disc(c, mx, my, u * 0.13, g(238));
  for (let l = 0; l < 3; l++) {
    const bw = u * (0.13 + l * 0.05);
    const off = t * u * (0.02 + l * 0.025);
    const first = Math.floor(off / bw);
    for (let i = first - 1; i < first + w / bw + 2; i++) {
      const r = rand(i + l * 71);
      const bh = h * (0.5 - l * 0.11) * (0.5 + r * 0.6);
      const x = i * bw - off;
      const y = h - bh;
      c.fillStyle = g([88, 46, 14][l]);
      c.fillRect(x, y, bw * 0.96, bh);
      if (r > 0.7) c.fillRect(x + bw * 0.45, y - h * 0.04, Math.max(1, bw * 0.05), h * 0.04);
      const cell = bw / 5;
      for (let wx = 1; wx < 4; wx++)
        for (let wy = 1; wy < bh / cell / 1.5; wy++)
          if (rand(i * 31 + wx * 7 + wy * 13 + l) > 0.66) {
            c.fillStyle = g([150, 200, 245][l], 0.75);
            c.fillRect(x + wx * cell + cell * 0.2, y + wy * cell * 1.5, cell * 0.5, cell * 0.75);
          }
    }
  }
};

const tunnel: Draw = (c, t, w, h) => {
  const u = Math.max(w, h);
  c.fillStyle = g(6);
  c.fillRect(0, 0, w, h);
  const cx = w / 2 + Math.sin(t * 0.7) * w * 0.05;
  const cy = h * 0.47;
  const f = mod(t * 3.2, 1);
  for (let i = 16; i >= 0; i--) {
    const z = i - f + 1;
    if (z < 0.15) continue;
    const r = (u * 0.62) / z;
    const a = Math.min(1, 1.5 / z);
    c.strokeStyle = g(225, a * 0.55);
    c.lineWidth = Math.max(0.6, r * 0.035);
    c.beginPath();
    c.arc(cx, cy, r, Math.PI * 0.86, Math.PI * 2.14);
    c.stroke();
    for (const ang of [-2.45, -0.69, -1.57])
      disc(c, cx + Math.cos(ang) * r * 0.93, cy + Math.sin(ang) * r * 0.93, Math.max(0.6, r * 0.04), g(255, a));
    c.fillStyle = g(230, a * 0.7);
    c.fillRect(cx - r * 0.02, cy + r * 0.44, r * 0.04, r * 0.16);
  }
  glow(c, cx, cy, u * 0.2, 255, 0.95);
};

const SCENES: Record<SceneId, Draw> = { skyline, tunnel };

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
