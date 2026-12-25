/**
 * Imports style presets. Each argument is a preset.json, or a folder holding preset folders
 * (presets/<id>/preset.json with an optional meta.json {description}, and for a style made from a script its
 * engine.zip, engine.tar.gz or engine.skill). Sound file names inside are replaced
 * with sfx ids (import the sound pack first); names that match no sound are listed.
 *   npm run import:presets            (imports ./presets)
 */
import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { importEngine } from '../server/engines.ts';
import { importPreset } from '../server/styles.ts';

const roots = process.argv.slice(2);
if (!roots.length) roots.push('presets');

async function presetFiles(p: string): Promise<string[]> {
  if (!(await stat(p)).isDirectory()) return [p];
  if (existsSync(join(p, 'preset.json'))) return [join(p, 'preset.json')];
  const out: string[] = [];
  for (const e of await readdir(p, { withFileTypes: true })) if (e.isDirectory()) out.push(...(await presetFiles(join(p, e.name))));
  return out;
}

const readJson = async (f: string) => JSON.parse(await readFile(f, 'utf8'));
let unmatchedAny = false;
for (const f of (await Promise.all(roots.map(presetFiles))).flat()) {
  const raw = await readJson(f);
  const metaFile = join(dirname(f), 'meta.json');
  const meta = existsSync(metaFile) ? await readJson(metaFile) : {};
  const id = String(raw.preset_id);
  const pic = existsSync(join('public', 'styles', `${id}.jpg`)) ? `/styles/${id}.jpg` : null;
  const vid = existsSync(join('public', 'styles', `${id}.mp4`)) ? `/styles/${id}.mp4` : null;
  // The engine goes first: a style must never be on offer without it.
  const engine = ['engine.zip', 'engine.tar.gz', 'engine.skill'].find((n) => existsSync(join(dirname(f), n)));
  if (engine) await importEngine(id, engine, await readFile(join(dirname(f), engine)));
  const r = await importPreset(raw, { description: meta.description ?? '', preview_image_url: meta.preview_image_url ?? pic, preview_video_url: meta.preview_video_url ?? vid });
  unmatchedAny ||= r.unmatched_sfx.length > 0;
  console.log(`${r.preset_id} v${r.version}  "${r.name}"  ${r.unmatched_sfx.length ? `UNMATCHED SFX: ${r.unmatched_sfx.join(', ')}` : 'all SFX matched'}${engine ? `  + ${engine}` : ''}${pic ? '' : '  (no preview image)'}`);
}
if (unmatchedAny) console.log('\nImport the missing sounds (npm run import:sfx) and run this again.');
