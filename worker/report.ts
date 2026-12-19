/**
 * The render report: what the finished MP4 measures, so Claude (and the user) can check it against the
 * style preset's targets. Picture statistics come from small frames sampled twice a second.
 */
import { spawn } from 'node:child_process';
import { FFMPEG, loudness, probe } from '../server/media/ffmpeg.ts';
import type { Timeline } from '../src/lib/timeline/schema.ts';
import { pacing } from './graph.ts';

export interface Report {
  duration_s: number;
  resolution: string;
  fps: number;
  integrated_lufs: number | null;
  true_peak_dbtp: number | null;
  loudness_range_lu: number | null;
  cuts_per_min: number;
  median_shot_s: number;
  shots: number;
  /** 0..1 averages over the sampled frames. */
  mean_luma: number;
  /** Standard deviation of luma, 0..0.5. */
  contrast: number;
  /** Mean HSV saturation, 0..1. */
  saturation: number;
  /** Mean (R - B), -1..1; positive is warm. */
  warmth_rb: number;
  /** The same picture numbers on the 0..255 scale style presets verify against. */
  luma_255: number;
  contrast_255: number;
  r_minus_b_255: number;
  size_bytes: number;
  warnings: string[];
}

const W = 72;
const H = 128;

/** Mean luma, luma spread, saturation and R-B warmth over frames sampled at 2 fps. */
export function pictureStats(file: string): Promise<{ mean_luma: number; contrast: number; saturation: number; warmth_rb: number }> {
  return new Promise((resolve, reject) => {
    const p = spawn(FFMPEG, ['-v', 'error', '-i', file, '-vf', `fps=2,scale=${W}:${H},format=rgb24`, '-f', 'rawvideo', '-'], { windowsHide: true });
    let n = 0, sum = 0, sum2 = 0, sat = 0, warm = 0;
    let carry: Buffer = Buffer.alloc(0);
    p.stdout.on('data', (d: Buffer) => {
      const buf: Buffer = carry.length ? Buffer.concat([carry, d]) : d;
      const whole = buf.length - (buf.length % 3);
      for (let i = 0; i < whole; i += 3) {
        const r = buf[i] / 255, g = buf[i + 1] / 255, b = buf[i + 2] / 255;
        const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        sum += y;
        sum2 += y * y;
        sat += mx > 0 ? (mx - mn) / mx : 0;
        warm += r - b;
        n++;
      }
      carry = buf.subarray(whole);
    });
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', reject);
    p.on('close', (code) => {
      if (code !== 0 || !n) return reject(new Error(`Frame sampling failed: ${err.slice(-400)}`));
      const mean = sum / n;
      const r3 = (x: number) => +x.toFixed(4);
      resolve({ mean_luma: r3(mean), contrast: r3(Math.sqrt(Math.max(0, sum2 / n - mean * mean))), saturation: r3(sat / n), warmth_rb: r3(warm / n) });
    });
  });
}

export async function makeReport(file: string, t: Timeline, warnings: string[]): Promise<Report> {
  const [info, loud, pic] = await Promise.all([probe(file), loudness(file), pictureStats(file)]);
  const pace = pacing(t);
  return {
    duration_s: +info.duration.toFixed(3),
    resolution: info.video ? `${info.video.width}x${info.video.height}` : 'none',
    fps: info.video?.fps ?? 0,
    integrated_lufs: loud.integrated_lufs,
    true_peak_dbtp: loud.true_peak_dbtp,
    loudness_range_lu: loud.lra,
    cuts_per_min: pace.cuts_per_min,
    median_shot_s: pace.median_shot_s,
    shots: pace.shots,
    ...pic,
    luma_255: +(pic.mean_luma * 255).toFixed(1),
    contrast_255: +(pic.contrast * 255).toFixed(1),
    r_minus_b_255: +(pic.warmth_rb * 255).toFixed(1),
    size_bytes: info.size_bytes,
    warnings,
  };
}
