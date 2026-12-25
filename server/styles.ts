import { all, exec, json, one } from './db/index.ts';
import { sfxByName } from './sfx.ts';

export interface StyleRow {
  preset_id: string;
  version: number;
  name: string;
  description: string;
  preview_image_url: string | null;
  preview_video_url: string | null;
  preset: string;
  unmatched_sfx: string;
  created_at: string;
}

/** One sound named in a preset: "Camera_Flash.MP3 (first 0.7 s)" → name and how much of it to play. */
export function parseSfxRef(text: string) {
  return text
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => {
      const m = p.match(/\(\s*first\s+([\d.]+)\s*s\s*\)\s*$/i);
      return { name: (m ? p.slice(0, m.index) : p).trim(), trim_s: m ? Number(m[1]) : null };
    });
}

/** A preset's list of sound events. Styles with their own engine keep a table of levels there instead: nothing to link. */
const sfxEvents = (preset: Record<string, unknown>) => {
  const events = (preset.sfx as { events?: unknown } | undefined)?.events;
  return Array.isArray(events) ? (events as Record<string, unknown>[]) : [];
};

/**
 * Replaces every sound file name in a preset (`sfx.events[].file`, or `sfx.files.<role>`) with sfx ids. The original text is kept as
 * `file_original`; combined sounds ("A + B") become arrays, and "(first N s)" becomes `trim_s`.
 * Returns the names nothing matched.
 */
export async function linkPresetSfx(preset: Record<string, unknown>) {
  const unmatched = new Set<string>();
  const events = sfxEvents(preset);
  for (const ev of events) {
    if (typeof ev.file !== 'string') continue;
    const parts = parseSfxRef(ev.file);
    const ids = await Promise.all(parts.map(async (p) => {
      const row = await sfxByName(p.name);
      if (!row) unmatched.add(p.name);
      return row?.id ?? null;
    }));
    ev.file_original = ev.file;
    delete ev.file;
    ev.sfx_id = ids.length === 1 ? ids[0] : ids;
    if (parts.some((p) => p.trim_s !== null)) ev.trim_s = parts.length === 1 ? parts[0].trim_s : parts.map((p) => p.trim_s);
  }
  // Presets that name their sounds once, as a set (`sfx.files.<role>.file_original`), with recipes using the
  // roles: each gets its sfx id next to the name.
  const files = (preset.sfx as { files?: Record<string, Record<string, unknown>> } | undefined)?.files ?? {};
  for (const f of Object.values(files)) {
    const name = typeof f?.file_original === 'string' ? f.file_original : typeof f?.file === 'string' ? f.file : null;
    if (!name) continue;
    const row = await sfxByName(parseSfxRef(name)[0].name);
    if (!row) unmatched.add(name);
    f.sfx_id = row?.id ?? null;
  }
  return [...unmatched];
}

/** Stores a preset version (replacing the same version if it is imported again). */
export async function importPreset(raw: Record<string, unknown>, meta: { description?: string; preview_image_url?: string | null; preview_video_url?: string | null } = {}) {
  const preset = structuredClone(raw);
  const id = String(preset.preset_id ?? '');
  if (!/^[\w-]+$/.test(id)) throw new Error('The preset has no preset_id.');
  const version = Number(preset.version ?? 1);
  const unmatched = await linkPresetSfx(preset);
  const name = String(preset.style_name ?? preset.name ?? id);
  await exec(
    `INSERT INTO style_presets (preset_id, version, name, description, preview_image_url, preview_video_url, preset, unmatched_sfx)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(preset_id, version) DO UPDATE SET name = excluded.name, description = excluded.description,
       preview_image_url = excluded.preview_image_url, preview_video_url = excluded.preview_video_url,
       preset = excluded.preset, unmatched_sfx = excluded.unmatched_sfx`,
    id, version, name, meta.description ?? '', meta.preview_image_url ?? null, meta.preview_video_url ?? null, JSON.stringify(preset), JSON.stringify(unmatched),
  );
  return { preset_id: id, version, name, unmatched_sfx: unmatched };
}

/** The newest version of every style, without the presets themselves: they are large and no list shows them. */
export async function listStyles() {
  return (await all<Omit<StyleRow, 'preset'>>(
    `SELECT s.preset_id, s.version, s.name, s.description, s.preview_image_url, s.preview_video_url, s.unmatched_sfx FROM style_presets s
     WHERE s.version = (SELECT MAX(version) FROM style_presets x WHERE x.preset_id = s.preset_id)
     ORDER BY s.preset_id`,
  )).map(styleSummary);
}

export const styleSummary = (r: Omit<StyleRow, 'preset'>) => ({
  style_id: r.preset_id,
  version: r.version,
  name: r.name,
  description: r.description,
  preview_image_url: r.preview_image_url,
  preview_video_url: r.preview_video_url,
  unmatched_sfx: json<string[]>(r.unmatched_sfx, []),
});

/** A style's full preset, newest version unless one is asked for. */
export async function getStyle(id: string, version?: number) {
  const r = version
    ? await one<StyleRow>('SELECT * FROM style_presets WHERE preset_id = ? AND version = ?', id, version)
    : await one<StyleRow>('SELECT * FROM style_presets WHERE preset_id = ? ORDER BY version DESC LIMIT 1', id);
  return r ? { ...styleSummary(r), preset: json<Record<string, unknown>>(r.preset, {}) } : null;
}

export const styleExists = async (id: string) => !!await one('SELECT 1 FROM style_presets WHERE preset_id = ?', id);

/**
 * Parts of a preset left out of what the model is sent, to save tokens:
 *   - where the style came from (references, measurements, its history, notes comparing it to other styles), not how to edit;
 *   - preset_id, version and style_name, which the reply already carries next to the preset;
 *   - `requires` (the tools the edit needs) and `engine` (its archive), which the connector covers.
 */
const NOT_FOR_EDITING = ['preset_id', 'version', 'style_name', 'references_used', 'what_comes_from_where', 'relation_to_r2', 'requires', 'engine', 'source', 'measured_reference', 'approved', 'changelog'];

/**
 * A preset cut down to what building an edit needs, as compact JSON: provenance notes go, and each sound keeps
 * its sfx id instead of the original file name. About a third smaller than the pretty-printed full preset.
 */
export function compactPreset(preset: Record<string, unknown>): Record<string, unknown> {
  const out = structuredClone(preset);
  for (const k of NOT_FOR_EDITING) delete out[k];
  const sfx = out.sfx as { files?: Record<string, Record<string, unknown>>; measured_peak_s?: unknown } | undefined;
  // Each sound's peak time is in list_sfx (peak_s), so the preset's own copy of those numbers is not needed.
  if (sfx) delete sfx.measured_peak_s;
  for (const ev of sfxEvents(out)) if (ev.sfx_id) delete ev.file_original;
  for (const f of Object.values(sfx?.files ?? {})) if (f?.sfx_id) delete f.file_original;
  return out;
}
