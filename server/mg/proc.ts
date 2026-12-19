/** Small helpers around ffmpeg and ffprobe. */
import { spawn } from 'node:child_process';

export class MgError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(message: string, status = 500, code = 'failed') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** Runs a command and gives back its stdout. Rejects with the end of stderr on failure. */
export function run(cmd: string, args: string[], opts: { onStderr?: (chunk: string) => void; stdin?: boolean } = {}) {
  const p = spawn(cmd, args, { windowsHide: true, stdio: [opts.stdin ? 'pipe' : 'ignore', 'pipe', 'pipe'] });
  const done = new Promise<string>((resolve, reject) => {
    let out = '';
    let err = '';
    p.stdout!.on('data', (d) => (out += d));
    p.stderr!.on('data', (d) => {
      err = (err + d).slice(-4000);
      opts.onStderr?.(String(d));
    });
    p.on('error', (e: NodeJS.ErrnoException) =>
      reject(e.code === 'ENOENT' ? new MgError(`${cmd} isn’t installed on the server.`, 500, 'no-ffmpeg') : e));
    p.on('close', (code) => (code === 0 ? resolve(out.trim()) : reject(new MgError(`${cmd} failed: ${err.trim().slice(-600)}`))));
  });
  return { proc: p, done };
}

export interface MediaInfo {
  duration: number;
  hasVideo: boolean;
  hasAudio: boolean;
  audioCodec?: string;
  width?: number;
  height?: number;
}

export async function probe(file: string): Promise<MediaInfo> {
  const json = await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height', '-of', 'json', file]).done;
  const data = JSON.parse(json) as { format?: { duration?: string }; streams?: { codec_type: string; codec_name?: string; width?: number; height?: number }[] };
  const streams = data.streams ?? [];
  const v = streams.find((s) => s.codec_type === 'video');
  const a = streams.find((s) => s.codec_type === 'audio');
  return {
    duration: Number(data.format?.duration ?? 0),
    hasVideo: !!v,
    hasAudio: !!a,
    audioCodec: a?.codec_name,
    width: v?.width,
    height: v?.height,
  };
}
