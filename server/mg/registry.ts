/**
 * The template registry. Every style pack is one script in server/mg/templates; add a new
 * pack by dropping its file there and listing it in PACK_FILES. The same scripts run in Node
 * (for MG.validate) and in the headless render page.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import vm from 'node:vm';

export const TEMPLATE_DIR = join(process.cwd(), 'server', 'mg', 'templates');
/** templates.js first: it defines MG; the others call MG.register. */
export const PACK_FILES = ['templates.js', 'style-minimal.js', 'style-bold.js', 'styles-premium-a.js', 'styles-premium-b.js', 'styles-premium-c.js', 'kinetic.js', 'captions.js'];

export interface PlanItem { template: string; start: number; end: number; props?: Record<string, unknown> }
export interface EditPlan { style?: string; safeLayout?: boolean; aspect?: '16:9' | '1:1'; items: PlanItem[] }
interface MGApi {
  validate(plan: unknown, videoLength?: number): { ok: boolean; errors: string[]; plan: EditPlan };
  STYLES: Record<string, { label: string; templates: string[] }>;
  TEMPLATES: Record<string, { caption?: boolean; free?: boolean; defaults: Record<string, unknown> }>;
}

let loaded: Promise<MGApi> | null = null;

/** MG, loaded once in a sandbox. Only validation and the template lists are used in Node. */
export function loadMG(): Promise<MGApi> {
  loaded ??= (async () => {
    const context = vm.createContext({ console });
    for (const f of PACK_FILES) vm.runInContext(await readFile(join(TEMPLATE_DIR, f), 'utf8'), context, { filename: f });
    return (context as unknown as { MG: MGApi }).MG;
  })();
  return loaded;
}

export async function validatePlan(plan: unknown, videoLength: number) {
  return (await loadMG()).validate(plan, videoLength);
}

/** The scripts, joined, for the render page. */
export async function packScripts() {
  return (await Promise.all(PACK_FILES.map((f) => readFile(join(TEMPLATE_DIR, f), 'utf8')))).join('\n;\n');
}

/** Fonts the templates ask for, embedded so rendering works offline. Devanagari falls back to Mukta. */
export async function fontFaces() {
  const nm = join(process.cwd(), 'node_modules');
  const data = async (p: string) => `url(data:font/woff2;base64,${(await readFile(join(nm, p))).toString('base64')}) format('woff2')`;
  const deva = 'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+25CC, U+A830-A839, U+A8E0-A8FF';
  const faces: string[] = [];
  for (const family of ['Anton', 'Archivo Black', 'Instrument Serif', 'DM Serif Display']) {
    const slug = family.toLowerCase().replaceAll(' ', '-');
    faces.push(`@font-face{font-family:'${family}';src:${await data(`@fontsource/${slug}/files/${slug}-latin-400-normal.woff2`)};}`);
  }
  faces.push(`@font-face{font-family:'Playfair Display';font-weight:400 900;src:${await data('@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2')};}`);
  for (const family of ['Montserrat', 'Inter']) {
    const slug = family.toLowerCase();
    faces.push(`@font-face{font-family:'${family}';font-weight:100 900;src:${await data(`@fontsource-variable/${slug}/files/${slug}-latin-wght-normal.woff2`)};}`);
    faces.push(`@font-face{font-family:'${family}';font-weight:100 900;src:${await data(`@fontsource-variable/${slug}/files/${slug}-latin-ext-wght-normal.woff2`)};unicode-range:U+0100-024F,U+1E00-1EFF;}`);
    for (const w of [500, 700, 800]) {
      faces.push(`@font-face{font-family:'${family}';font-weight:${w === 500 ? '100 600' : w === 700 ? '601 750' : '751 900'};src:${await data(`@fontsource/mukta/files/mukta-devanagari-${w}-normal.woff2`)};unicode-range:${deva};}`);
    }
  }
  for (const w of [500, 700, 800]) {
    faces.push(`@font-face{font-family:'Mukta';font-weight:${w};src:${await data(`@fontsource/mukta/files/mukta-latin-${w}-normal.woff2`)};}`);
    faces.push(`@font-face{font-family:'Mukta';font-weight:${w};src:${await data(`@fontsource/mukta/files/mukta-devanagari-${w}-normal.woff2`)};unicode-range:${deva};}`);
  }
  return faces.join('\n');
}
