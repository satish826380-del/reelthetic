import { copyFile, mkdir } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { all, exec, json, one } from './db/index.ts';
import { FFMPEG, loudness, probe, runBytes } from './media/ffmpeg.ts';

/**
 * Sounds ship with the app in public/sfx (they're part of the library, not user files), so they are
 * served as plain static files. storage_key is `sfx/<file>`, which is also the public path.
 */
export const sfxUrl = (key: string, base = '') => `${base}/${key}`;

export interface SfxRow {
  id: string;
  name: string;
  tags: string;
  duration_s: number;
  peak_s: number;
  loudness_db: number;
  storage_key: string;
  created_at: string;
}

/** Words in file names that say what a sound is, mapped to the tags we search by. */
const TAG_WORDS: Record<string, string[]> = {
  whoosh: ['whoosh', 'transition'], swish: ['whoosh', 'transition'], swoosh: ['whoosh', 'transition'], woosh: ['whoosh', 'transition'],
  pop: ['pop', 'ui'], click: ['click', 'ui'], ui: ['ui'], menu: ['ui'], complete: ['ui', 'success'],
  shutter: ['camera', 'shutter'], camera: ['camera'], flash: ['flash', 'camera'], burst: ['camera', 'burst'], lens: ['camera'],
  riser: ['riser', 'build'], impact: ['impact', 'hit'], bass: ['bass', 'hit'], hit: ['hit'], boom: ['impact', 'hit'],
  bell: ['bell', 'ding'], ding: ['ding'], typing: ['typing', 'text'], text: ['text'], digital: ['digital', 'tech'], data: ['tech', 'data'],
  opening: ['opening', 'intro'], crank: ['mechanical'], metal: ['mechanical'], glitch: ['glitch'], notification: ['ui'],
};

/** Lowercase words of a file name, without extension, brackets or separators. */
export function nameWords(name: string) {
  return name
    .replace(/\.[a-z0-9]{2,4}$/i, '')
    .toLowerCase()
    .replace(/[_()[\],.+-]+/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

/** A comparable form of a sound's file name: "Camera_Mobile_Phone_Use_w__Text_Flash.MP3" ≡ "Camera Mobile Phone (Use w_ Text Flash).MP3". */
export const normName = (name: string) => nameWords(name).join(' ');

export function tagsFor(name: string) {
  const tags = new Set<string>();
  for (const w of nameWords(name)) for (const t of TAG_WORDS[w] ?? []) tags.add(t);
  return [...tags];
}

/** A short slug id like "swish-whoosh-01" that isn't taken yet. */
export async function slugFor(name: string, taken: (id: string) => Promise<boolean>) {
  const words = nameWords(name).filter((w) => !/^\d{4,}$/.test(w) && !['es', 'epidemic', 'sound', 'use', 'w'].includes(w));
  const base = ([...new Set(words)].slice(0, 3).join('-') || 'sfx').replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-');
  for (let n = 1; ; n++) {
    const id = `${base}-${String(n).padStart(2, '0')}`;
    if (!(await taken(id))) return id;
  }
}

/** Length, time of the loudest sample and loudness of a sound file. */
export async function analyseSfx(file: string) {
  const info = await probe(file);
  if (!info.audio) throw new Error('This file has no audio.');
  const RATE = 22050;
  const buf = await runBytes(FFMPEG, ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-']);
  const n = Math.floor(buf.length / 4);
  let peak = 0;
  let at = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.abs(buf.readFloatLE(i * 4));
    sum += v * v;
    if (v > peak) {
      peak = v;
      at = i;
    }
  }
  const duration = info.duration || n / RATE;
  const l = await loudness(file);
  // Very short sounds give ebur128 no integrated reading: fall back to RMS in dBFS.
  const rms = n ? 10 * Math.log10(sum / n || 1e-12) : -70;
  const lufs = l.integrated_lufs !== null && Number.isFinite(l.integrated_lufs) && l.integrated_lufs > -70 ? l.integrated_lufs : rms;
  return { duration_s: round(duration, 3), peak_s: round(at / RATE, 3), loudness_db: round(lufs, 1) };
}

const round = (v: number, d: number) => Math.round(v * 10 ** d) / 10 ** d;

/** Stores one sound, keeping its original file name. Re-importing a name that is already there updates it in place. */
export async function importSfx(name: string, file: string, extraTags: string[] = []) {
  const stats = await analyseSfx(file);
  const existing = await one<SfxRow>('SELECT * FROM sfx WHERE name = ?', name);
  const id = existing?.id ?? await slugFor(name, async (x) => !!await one('SELECT 1 FROM sfx WHERE id = ?', x));
  const key = `sfx/${id}${extname(name).toLowerCase() || '.mp3'}`;
  // Into the app's public folder: commit the new file so the deployed site serves it too.
  await mkdir(join(process.cwd(), 'public', 'sfx'), { recursive: true });
  await copyFile(file, join(process.cwd(), 'public', key));
  const tags = [...new Set([...tagsFor(name), ...extraTags.map((t) => t.toLowerCase().trim()).filter(Boolean)])];
  await exec(
    `INSERT INTO sfx (id, name, tags, duration_s, peak_s, loudness_db, storage_key) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, tags = excluded.tags, duration_s = excluded.duration_s,
       peak_s = excluded.peak_s, loudness_db = excluded.loudness_db, storage_key = excluded.storage_key`,
    id, name, JSON.stringify(tags), stats.duration_s, stats.peak_s, stats.loudness_db, key,
  );
  return sfxOut((await one<SfxRow>('SELECT * FROM sfx WHERE id = ?', id))!);
}

export function sfxOut(r: SfxRow, base = '') {
  return { id: r.id, name: r.name, tags: json<string[]>(r.tags, []), duration_s: r.duration_s, peak_s: r.peak_s, loudness_db: r.loudness_db, file_url: sfxUrl(r.storage_key, base) };
}

/** Every sound, optionally only those carrying all of the given tags. */
export async function listSfx(tags: string[] = [], base = '') {
  const want = tags.map((t) => t.toLowerCase());
  return await (await all<SfxRow>('SELECT * FROM sfx ORDER BY id'))
    .map((r) => sfxOut(r, base))
    .filter((s) => want.every((t) => s.tags.includes(t)));
}

/** Finds the sound a preset names by file name, however its spaces and brackets were written. */
export async function sfxByName(name: string) {
  const want = normName(name);
  return await (await all<SfxRow>('SELECT * FROM sfx')).find((r) => normName(r.name) === want) ?? null;
}
