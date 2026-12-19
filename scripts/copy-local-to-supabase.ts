/**
 * One-time copy of the old local data (.data/reelthetic.db and .data/storage) into Supabase.
 * Rows already in Supabase are left alone, so it is safe to run twice.
 *
 *   npm run copy:supabase                 # everything
 *   npm run copy:supabase -- --library    # only sounds and style presets
 */
import { existsSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { sql } from '../server/db/index.ts';
import { put } from '../server/storage.ts';

const DIR = process.env.DATA_DIR || join(process.cwd(), '.data');
const libraryOnly = process.argv.includes('--library');
const local = new DatabaseSync(join(DIR, 'reelthetic.db'), { readOnly: true });

// Parents before children, so foreign keys hold.
const TABLES = libraryOnly
  ? ['sfx', 'style_presets']
  : ['users', 'projects', 'media', 'timeline_versions', 'sfx', 'render_jobs', 'media_analysis', 'style_presets', 'oauth_clients'];

const db = sql();
for (const table of TABLES) {
  const rows = local.prepare(`SELECT * FROM ${table}`).all() as Record<string, unknown>[];
  let added = 0;
  for (const row of rows) {
    const cols = Object.keys(row);
    const r = await db.unsafe(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(', ')}) ON CONFLICT DO NOTHING`,
      cols.map((c) => (typeof row[c] === 'bigint' ? Number(row[c]) : row[c])) as never[],
    );
    added += r.count;
  }
  console.log(`${table}: ${added} of ${rows.length} rows copied`);
}

// Files (user uploads and renders) only for a full copy: sounds ship with the app in public/sfx.
const root = join(DIR, 'storage');
async function walk(p: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(p, { withFileTypes: true })) out.push(...(e.isDirectory() ? await walk(join(p, e.name)) : e.name.endsWith('.part') ? [] : [join(p, e.name)]));
  return out;
}
if (!libraryOnly && existsSync(root)) {
  const files = (await walk(root)).map((f) => relative(root, f).split(sep).join('/')).filter((k) => !k.startsWith('sfx/'));
  let n = 0;
  for (const key of files) {
    await put(key, await readFile(join(root, ...key.split('/'))));
    if (++n % 10 === 0 || n === files.length) console.log(`files: ${n} of ${files.length}`);
  }
}
await db.end();
