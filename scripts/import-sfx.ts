/**
 * Imports a sound pack: every audio file in the given folders (or the given files), keeping each
 * original file name and measuring length, time of the loudest point and loudness with FFmpeg.
 *   npm run import:sfx -- "C:/path/to/sound pack" [--tags=ui,brand]
 */
import { readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { importSfx } from '../server/sfx.ts';
import { writeSoundPack } from '../server/soundPack.ts';

const AUDIO = /\.(mp3|wav|m4a|aac|ogg|flac|aif|aiff)$/i;
const args = process.argv.slice(2);
const tags = (args.find((a) => a.startsWith('--tags='))?.slice(7) ?? '').split(',').filter(Boolean);
const paths = args.filter((a) => !a.startsWith('--'));
if (!paths.length) {
  console.error('Usage: npm run import:sfx -- <folder or files> [--tags=a,b]');
  process.exit(1);
}

async function files(p: string): Promise<string[]> {
  if (!(await stat(p)).isDirectory()) return [p];
  const out: string[] = [];
  for (const e of await readdir(p, { withFileTypes: true })) {
    if (e.name.startsWith('.') || e.name === '__MACOSX') continue;
    out.push(...(e.isDirectory() ? await files(join(p, e.name)) : AUDIO.test(e.name) ? [join(p, e.name)] : []));
  }
  return out;
}

let failed = 0;
for (const f of (await Promise.all(paths.map(files))).flat()) {
  try {
    const s = await importSfx(basename(f), f, tags);
    console.log(`${s.id.padEnd(28)} ${s.duration_s.toFixed(2).padStart(6)} s  peak ${s.peak_s.toFixed(2).padStart(5)} s  ${String(s.loudness_db).padStart(6)} dB  [${s.tags.join(', ')}]  ${s.name}`);
  } catch (e) {
    failed++;
    console.error(`FAILED ${basename(f)}: ${(e as Error).message}`);
  }
}
// The zip people attach when Claude can't download the sounds itself: commit it with the new files.
await writeSoundPack();
process.exit(failed ? 1 : 0);
