/** Pure helpers for the prepare job: pauses from ffmpeg's silencedetect, face-track smoothing and summary. */

export interface Pause {
  start: number;
  end: number;
  duration: number;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r4 = (n: number) => Math.round(n * 10000) / 10000;

/** Reads silencedetect's log. A silence still open at the end runs to `duration`. */
export function parseSilences(stderr: string, duration: number, min = 0.3): Pause[] {
  const out: Pause[] = [];
  let open: number | null = null;
  for (const m of stderr.matchAll(/silence_(start|end): (-?[\d.]+)/g)) {
    const t = Math.max(0, Number(m[2]));
    if (m[1] === 'start') open = t;
    else if (open !== null) {
      out.push({ start: r3(open), end: r3(Math.min(t, duration)), duration: r3(Math.min(t, duration) - open) });
      open = null;
    }
  }
  if (open !== null && duration - open > 0) out.push({ start: r3(open), end: r3(duration), duration: r3(duration - open) });
  return out.filter((p) => p.duration >= min);
}

/** One raw detection: time, then the box (normalised x, y, w, h of the top-left corner and size) and score, or null. */
export type RawFace = [number, number, number, number, number, number] | [number, null];
/** A smoothed sample: [t, x, y, w, h] or [t, null] where no face is known. */
export type FaceBox = [number, number, number, number, number] | [number, null];

/**
 * Smooths a face track sampled every `every` seconds. Gaps up to `bridge` seconds are filled by
 * straight lines; then centre and size are averaged over a window of ±`half` samples, so the box glides
 * instead of jittering. Longer gaps stay null.
 */
export function smoothFaces(raw: RawFace[], every = 0.1, bridge = 0.5, half = 2): FaceBox[] {
  const n = raw.length;
  // Work on centre and size: x, y move together, so averaging them separately keeps the box steady.
  const v: (null | [number, number, number, number])[] = raw.map((r) => (r[1] === null ? null : [r[1] + r[3] / 2, r[2] + r[4] / 2, r[3], r[4]]));
  const maxGap = Math.round(bridge / every);
  for (let i = 0; i < n; i++) {
    if (v[i] !== null) continue;
    let j = i;
    while (j < n && v[j] === null) j++;
    const a = v[i - 1];
    const b = v[j];
    if (a && b && j - i <= maxGap) {
      for (let k = i; k < j; k++) {
        const f = (k - i + 1) / (j - i + 1);
        v[k] = [0, 1, 2, 3].map((c) => a[c] + (b[c] - a[c]) * f) as [number, number, number, number];
      }
    }
    i = j;
  }
  return raw.map((r, i) => {
    const t = r[0];
    if (!v[i]) return [t, null];
    const acc = [0, 0, 0, 0];
    let w = 0;
    for (let k = Math.max(0, i - half); k <= Math.min(n - 1, i + half); k++) {
      const s = v[k];
      if (!s) continue;
      for (let c = 0; c < 4; c++) acc[c] += s[c];
      w++;
    }
    const [cx, cy, bw, bh] = acc.map((x) => x / w);
    return [r3(t), r4(cx - bw / 2), r4(cy - bh / 2), r4(bw), r4(bh)];
  });
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const pct = (xs: number[], p: number) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))];
};

/** What Claude needs to frame shots: how often there is a face, where it usually sits and how much it moves. */
export function faceSummary(track: FaceBox[], every: number) {
  const found = track.filter((b): b is [number, number, number, number, number] => b[1] !== null);
  const cx = found.map((b) => b[1] + b[3] / 2);
  const cy = found.map((b) => b[2] + b[4] / 2);
  const h = found.map((b) => b[4]);
  const round = (x: number | null) => (x === null ? null : r3(x));
  // Stretches without a face longer than a second.
  const gaps: { start: number; end: number }[] = [];
  let from: number | null = null;
  for (const b of track) {
    if (b[1] === null && from === null) from = b[0];
    if (b[1] !== null && from !== null) {
      if (b[0] - from >= 1) gaps.push({ start: r3(from), end: r3(b[0]) });
      from = null;
    }
  }
  if (from !== null && track.length && track[track.length - 1][0] + every - from >= 1) gaps.push({ start: r3(from), end: r3(track[track.length - 1][0] + every) });
  return {
    samples: track.length,
    every,
    coverage: track.length ? r3(found.length / track.length) : 0,
    center_x: round(median(cx)),
    center_y: round(median(cy)),
    height: round(median(h)),
    center_x_range: [round(pct(cx, 0.1)), round(pct(cx, 0.9))],
    center_y_range: [round(pct(cy, 0.1)), round(pct(cy, 0.9))],
    no_face: gaps.slice(0, 50),
  };
}
