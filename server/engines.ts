/**
 * Engines: the programs that draw the styles made from a script (Map story, Paper cut-out). They are too big for a
 * tool reply, so Claude's sandbox downloads them from a link signed for one paid edit. The link works for an hour,
 * and only while that edit's 48 hours last and it isn't refunded. A style is script-based when it has an engine.
 */
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError } from './auth.ts';
import { all, exec, one } from './db/index.ts';

/** Vercel refuses replies over 4.5 MB. */
export const MAX_ENGINE_BYTES = 4 * 1024 * 1024;
export const ENGINE_LINK_S = 60 * 60;
const DAY_S = 86_400;
const nowS = () => Math.floor(Date.now() / 1000);

const sign = (what: string) => {
  const s = process.env.OAUTH_SECRET || process.env.STORAGE_SIGNING_SECRET;
  if (!s) throw new Error('Set OAUTH_SECRET (or STORAGE_SIGNING_SECRET) to sign engine links.');
  return createHmac('sha256', s).update(what).digest('base64url');
};
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export interface EngineInfo {
  style_id: string;
  file_name: string;
  sha256: string;
}

export const engineInfo = async (styleId: string) =>
  (await one<EngineInfo>('SELECT style_id, file_name, sha256 FROM style_engines WHERE style_id = ?', styleId)) ?? null;

/** The ids of the styles made from a script. */
export const scriptStyles = async () => new Set((await all<{ style_id: string }>('SELECT style_id FROM style_engines')).map((r) => r.style_id));

/** The token in an engine link: the edit, when the link ends, and a signature over both. */
export function engineToken(editId: string, at = nowS()) {
  const body = `${editId}.${at + ENGINE_LINK_S}`;
  return `${body}.${sign(`engine\n${body}`)}`;
}

/** The edit a token is for, or null when it was changed or has run out. */
export function readEngineToken(token: string, at = nowS()): string | null {
  const m = token.match(/^([0-9a-f-]{36})\.(\d{10})\.([\w-]{43})$/);
  if (!m || !same(m[3], sign(`engine\n${m[1]}.${m[2]}`)) || Number(m[2]) < at) return null;
  return m[1];
}

/**
 * A code the sandbox gets by opening /api/engines/check. start_edit asks for it, so nobody pays for a film whose
 * engine their Claude can't download. Good for the rest of the day it was given and the next.
 */
export const networkCode = (at = nowS()) => sign(`engine-check\n${Math.floor(at / DAY_S)}`).slice(0, 12);
export const networkCodeOk = (code: string | undefined, at = nowS()) => !!code && [at, at - DAY_S].some((t) => same(code.trim(), networkCode(t)));

/** The archive behind a link. */
export async function openEngine(token: string) {
  const editId = readEngineToken(token);
  const row = editId
    ? await one<{ file_name: string; archive: Uint8Array }>(
        `SELECT g.file_name, g.archive FROM edits e JOIN style_engines g ON g.style_id = e.style_id
         WHERE e.id = ? AND e.status <> 'refunded' AND e.preset_until > now()`,
        editId,
      )
    : null;
  if (!row) throw new HttpError(404, 'This link is unknown or has expired. Call get_style_preset with the edit_id for a new one.');
  return row;
}

/** Stores a style's engine, replacing the one it had. */
export async function importEngine(styleId: string, fileName: string, archive: Uint8Array) {
  if (!archive.byteLength || archive.byteLength > MAX_ENGINE_BYTES) throw new Error(`${fileName} must be at most ${MAX_ENGINE_BYTES / 1024 / 1024} MB.`);
  await exec(
    `INSERT INTO style_engines (style_id, file_name, sha256, archive) VALUES (?, ?, ?, ?)
     ON CONFLICT (style_id) DO UPDATE SET file_name = excluded.file_name, sha256 = excluded.sha256, archive = excluded.archive, updated_at = now()`,
    styleId, fileName, createHash('sha256').update(archive).digest('hex'), archive,
  );
}
