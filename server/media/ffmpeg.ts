/** ffmpeg / ffprobe helpers shared by the web app and the render worker. Plain Node, no Next imports. */
import { spawn } from 'node:child_process';

export const FFMPEG = process.env.FFMPEG_PATH || 'ffmpeg';
export const FFPROBE = process.env.FFPROBE_PATH || 'ffprobe';

export interface RunOptions {
  /** Called with each line ffmpeg prints on stdout (use with `-progress pipe:1`). */
  onLine?: (line: string) => void;
  signal?: AbortSignal;
}

/** Runs a command; resolves with stdout and stderr, rejects with the end of stderr. */
export function run(cmd: string, args: string[], opts: RunOptions = {}): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal: opts.signal });
    let out = '';
    let err = '';
    let partial = '';
    p.stdout.on('data', (d: Buffer) => {
      const s = String(d);
      if (out.length < 4_000_000) out += s;
      if (opts.onLine) {
        const lines = (partial + s).split(/\r?\n/);
        partial = lines.pop() ?? '';
        lines.forEach(opts.onLine);
      }
    });
    p.stderr.on('data', (d: Buffer) => {
      err = (err + d).slice(-200_000);
    });
    p.on('error', (e: NodeJS.ErrnoException) => reject(e.code === 'ENOENT' ? new Error(`${cmd} is not installed or not on PATH.`) : e));
    p.on('close', (code) => (code === 0 ? resolve({ stdout: out, stderr: err }) : reject(new Error(`${cmd} exited ${code}: ${err.trim().slice(-1500)}`))));
  });
}

export interface ProbeInfo {
  duration: number;
  size_bytes: number;
  format: string;
  video: null | { codec: string; width: number; height: number; rotation: number; fps: number; display_width: number; display_height: number; pix_fmt: string };
  audio: null | { codec: string; sample_rate: number; channels: number };
}

const rate = (r?: string) => {
  if (!r) return 0;
  const [a, b] = r.split('/').map(Number);
  return b ? a / b : a || 0;
};

export async function probe(file: string): Promise<ProbeInfo> {
  const { stdout } = await run(FFPROBE, ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', file]);
  const d = JSON.parse(stdout) as {
    format?: { duration?: string; size?: string; format_name?: string };
    streams?: {
      codec_type: string; codec_name?: string; width?: number; height?: number; avg_frame_rate?: string; r_frame_rate?: string; pix_fmt?: string;
      sample_rate?: string; channels?: number; tags?: { rotate?: string }; side_data_list?: { rotation?: number }[];
    }[];
  };
  const v = d.streams?.find((s) => s.codec_type === 'video');
  const a = d.streams?.find((s) => s.codec_type === 'audio');
  let video: ProbeInfo['video'] = null;
  if (v) {
    const rotation = Number(v.side_data_list?.find((s) => s.rotation !== undefined)?.rotation ?? v.tags?.rotate ?? 0);
    const turned = Math.abs(rotation) % 180 === 90;
    video = {
      codec: v.codec_name ?? '',
      width: v.width ?? 0,
      height: v.height ?? 0,
      rotation,
      fps: +(rate(v.avg_frame_rate) || rate(v.r_frame_rate)).toFixed(3),
      display_width: turned ? v.height ?? 0 : v.width ?? 0,
      display_height: turned ? v.width ?? 0 : v.height ?? 0,
      pix_fmt: v.pix_fmt ?? '',
    };
  }
  return {
    duration: Number(d.format?.duration ?? 0),
    size_bytes: Number(d.format?.size ?? 0),
    format: d.format?.format_name ?? '',
    video,
    audio: a ? { codec: a.codec_name ?? '', sample_rate: Number(a.sample_rate ?? 0), channels: a.channels ?? 0 } : null,
  };
}

/** Integrated loudness, true peak and loudness range of a file, from ffmpeg's ebur128 filter. */
export async function loudness(file: string, start?: number, duration?: number) {
  const seek = start !== undefined ? ['-ss', String(start)] : [];
  const len = duration !== undefined ? ['-t', String(duration)] : [];
  const { stderr } = await run(FFMPEG, ['-hide_banner', '-nostats', ...seek, ...len, '-i', file, '-vn', '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-']);
  const tail = stderr.slice(stderr.lastIndexOf('Summary:'));
  const num = (re: RegExp) => {
    const m = tail.match(re);
    return m ? Number(m[1]) : null;
  };
  return { integrated_lufs: num(/I:\s+(-?[\d.]+|-inf)\s+LUFS/), true_peak_dbtp: num(/Peak:\s+(-?[\d.]+|-inf)\s+dBFS/), lra: num(/LRA:\s+(-?[\d.]+)\s+LU/) };
}

/** Runs a command and resolves with its raw stdout bytes (for decoded audio and the like). */
export function runBytes(cmd: string, args: string[], signal?: AbortSignal): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], signal });
    const chunks: Buffer[] = [];
    let err = '';
    p.stdout.on('data', (d: Buffer) => chunks.push(d));
    p.stderr.on('data', (d: Buffer) => (err = (err + d).slice(-20_000)));
    p.on('error', (e: NodeJS.ErrnoException) => reject(e.code === 'ENOENT' ? new Error(`${cmd} is not installed or not on PATH.`) : e));
    p.on('close', (code) => (code === 0 ? resolve(Buffer.concat(chunks)) : reject(new Error(`${cmd} exited ${code}: ${err.trim().slice(-1500)}`))));
  });
}
