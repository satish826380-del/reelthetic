/**
 * The moving pictures beside the sign-in form. Each scene is a small black-and-white animation
 * drawn to a canvas, so no video has to load.
 */
export type SceneId = 'skyline' | 'driver' | 'tunnel' | 'road' | 'waves';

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

const driver: Draw = (c, t, w, h) => {
  const u = Math.min(w, h);
  sky(c, w, h, [22, 58, 30]);
  for (let i = 0; i < 16; i++) {
    const s = 0.4 + rand(i) * 1.2;
    const x = mod(rand(i + 40) * w * 1.4 - t * u * 0.5 * s, w * 1.4) - w * 0.2;
    disc(c, x, h * (0.12 + rand(i + 9) * 0.5), u * 0.05 * s + 2, g(255, 0.1 + rand(i + 3) * 0.28));
  }
  const cx = w * 0.46;
  const hy = h * 0.46 + Math.sin(t * 1.4) * h * 0.004;
  const r = u * 0.2;
  c.save();
  c.shadowColor = g(255, 0.75);
  c.shadowBlur = u * 0.06;
  c.shadowOffsetX = u * 0.018;
  c.fillStyle = g(9);
  c.beginPath();
  c.moveTo(cx - u * 0.52, h);
  c.bezierCurveTo(cx - u * 0.5, hy + r * 2.1, cx - r * 1.4, hy + r * 1.8, cx - r * 0.55, hy + r * 1.45);
  c.lineTo(cx - r * 0.55, hy + r * 0.7);
  c.bezierCurveTo(cx - r * 1.35, hy - r * 0.2, cx - r * 0.95, hy - r * 1.35, cx, hy - r * 1.3);
  c.bezierCurveTo(cx + r * 0.8, hy - r * 1.3, cx + r * 0.95, hy - r * 0.6, cx + r * 0.88, hy - r * 0.2);
  c.lineTo(cx + r * 1.16, hy + r * 0.22);
  c.lineTo(cx + r * 0.92, hy + r * 0.32);
  c.lineTo(cx + r * 0.9, hy + r * 0.72);
  c.bezierCurveTo(cx + r * 0.8, hy + r * 0.98, cx + r * 0.4, hy + r * 0.85, cx + r * 0.35, hy + r * 1.4);
  c.bezierCurveTo(cx + r * 1.6, hy + r * 1.8, cx + u * 0.46, hy + r * 2.2, cx + u * 0.5, h);
  c.closePath();
  c.fill();
  c.restore();
  const sweep = mod(t * 0.55, 1.6);
  glow(c, w * (1.2 - sweep * 1.2), h * 0.3, u * 0.7, 255, 0.22);
  c.lineWidth = u * 0.035;
  c.strokeStyle = g(4);
  c.beginPath();
  c.arc(w * 0.86, h * 1.02, u * 0.4, Math.PI, Math.PI * 1.6);
  c.stroke();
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

const road: Draw = (c, t, w, h) => {
  const hz = h * 0.5;
  sky(c, w, h, [10, 40, 140]);
  const ridge = (amp: number, v: number, seed: number) => {
    c.fillStyle = g(v);
    c.beginPath();
    c.moveTo(0, hz + 2);
    for (let i = 0; i <= 12; i++) c.lineTo((i / 12) * w, hz - h * amp * (0.3 + rand(i + seed)));
    c.lineTo(w, hz + 2);
    c.fill();
  };
  ridge(0.11, 72, 3);
  ridge(0.055, 38, 27);
  c.fillStyle = g(16);
  c.fillRect(0, hz, w, h - hz);
  const vx = w * (0.5 + Math.sin(t * 0.6) * 0.05);
  c.fillStyle = g(42);
  c.beginPath();
  c.moveTo(vx - 1, hz);
  c.lineTo(vx + 1, hz);
  c.lineTo(w * 1.15, h);
  c.lineTo(-w * 0.15, h);
  c.fill();
  glow(c, w / 2, h, w * 0.75, 255, 0.3);
  const f = mod(t * 2.6, 1);
  for (let i = 14; i >= 0; i--) {
    const z = i + 1 - f;
    const p = 1 / Math.max(z, 0.1);
    const y = hz + (h - hz) * p;
    const x = vx + (w / 2 - vx) * p;
    const p2 = 1 / (Math.max(z, 0.1) + 0.45);
    const y2 = hz + (h - hz) * p2;
    const x2 = vx + (w / 2 - vx) * p2;
    c.fillStyle = g(235, 0.9);
    c.beginPath();
    c.moveTo(x - w * 0.018 * p, y);
    c.lineTo(x + w * 0.018 * p, y);
    c.lineTo(x2 + w * 0.018 * p2, y2);
    c.lineTo(x2 - w * 0.018 * p2, y2);
    c.fill();
    for (const s of [-1, 1]) {
      const px = x + s * w * 0.78 * p;
      c.fillStyle = g(170, Math.min(1, p * 2));
      c.fillRect(px, y - h * 0.16 * p, Math.max(0.6, w * 0.02 * p), h * 0.16 * p);
      disc(c, px + w * 0.01 * p, y - h * 0.13 * p, Math.max(0.5, w * 0.018 * p), g(255));
    }
  }
};

const waves: Draw = (c, t, w, h) => {
  const u = Math.min(w, h);
  const hz = h * 0.4;
  sky(c, w, h, [44, 128, 206, 60]);
  disc(c, w * 0.3, hz - h * 0.07, u * 0.09, g(250));
  glow(c, w * 0.3, hz - h * 0.07, u * 0.45, 255, 0.45);
  c.fillStyle = g(24);
  c.beginPath();
  c.moveTo(w * 0.6, hz + 2);
  c.lineTo(w * 0.68, hz - h * 0.05);
  c.lineTo(w * 0.84, hz - h * 0.085);
  c.lineTo(w, hz - h * 0.11);
  c.lineTo(w, hz + 2);
  c.fill();
  c.fillRect(w * 0.82, hz - h * 0.19, u * 0.035, h * 0.12);
  disc(c, w * 0.82 + u * 0.017, hz - h * 0.195, u * 0.022, g(255));
  for (let l = 0; l < 9; l++) {
    const y = hz + h * 0.01 + Math.pow(l / 9, 1.5) * h * 0.62;
    const amp = h * (0.003 + l * 0.0035);
    const at = (x: number) =>
      y + Math.sin((x / w) * (15 - l) + t * (1.1 + l * 0.1) + l * 2) * amp + Math.sin((x / w) * 6 - t * 0.8 + l) * amp;
    c.beginPath();
    c.moveTo(0, h);
    for (let i = 0; i <= 24; i++) c.lineTo((i / 24) * w, at((i / 24) * w));
    c.lineTo(w, h);
    c.fillStyle = g(138 - l * 14);
    c.fill();
    c.strokeStyle = g(255, 0.16 + l * 0.03);
    c.lineWidth = Math.max(0.6, u * 0.004);
    c.stroke();
  }
};

const SCENES: Record<SceneId, Draw> = { skyline, driver, tunnel, road, waves };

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
