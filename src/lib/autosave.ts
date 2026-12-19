import { useEditor } from '../store/editor';
import { useJobs } from '../store/jobs';
import { adoptFile, fileFor } from './upload';
import { uid } from './utils';

/**
 * Keeps the project in this browser: the edit goes to IndexedDB a second after the last change,
 * and only the parts that changed are written (each part of the project is its own record),
 * and imported videos and sounds are stored there too, so a reload picks up where you left off.
 * Nothing leaves the device.
 */

const DB = 'reelthetic';
const VERSION = 1;
const WAIT_MS = 1000;

/** The parts of the editor that make up the project, as opposed to what's on screen right now. */
const EDITOR_KEYS = [
  'mode', 'length', 'options', 'excluded', 'messages', 'projectName', 'aspect',
  'clips', 'tracks', 'media', 'startFx', 'transcripts', 'references', 'activeRefId', 'playhead', 'zoom', 'volume', 'snapping', 'magnetic',
  'proxies',
] as const;
const CHANGE_KEYS = EDITOR_KEYS.filter((k) => k !== 'playhead');
const JOB_KEYS = ['language', 'accuracy', 'captionScope'] as const;

/** The old format: the whole project in one record, rewritten on every change. Still read. */
interface Saved {
  version: 1;
  savedAt: number;
  editor: Record<string, unknown>;
  jobs: Record<string, unknown>;
}

/** The current format: one record per part (`editor:clips`, `editor:media`, ..., `jobs`) plus this. */
interface Meta {
  version: 2;
  savedAt: number;
}
const META = 'meta';
const part = (key: string) => `editor:${key}`;
const JOBS = 'jobs';

/** Where a blob URL's file is kept, written in the project instead of the URL. */
const FILE = 'file:';

let db: Promise<IDBDatabase> | null = null;
function open() {
  db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('project');
      req.result.createObjectStore('files');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return db;
}

async function run<T>(store: 'project' | 'files', mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await open();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, mode);
    const req = act(tx.objectStore(store));
    tx.oncomplete = () => resolve(req.result);
    tx.onerror = tx.onabort = () => reject(tx.error ?? req.error);
  });
}

/** The id each imported file is stored under, by its blob URL. */
const ids = new Map<string, string>();
/** Ids already written to IndexedDB. */
const stored = new Set<string>();

/** Writes a file the first time the project refers to it. */
async function keep(url: string): Promise<string | null> {
  let id = ids.get(url);
  if (id && stored.has(id)) return id;
  const file = fileFor(url);
  if (!file) return null;
  id ??= uid('file');
  ids.set(url, id);
  await run('files', 'readwrite', (s) => s.put(file, id));
  stored.add(id);
  return id;
}

/** Every blob URL in a value, so their files can be stored first. */
function blobUrls(value: unknown, out = new Set<string>()) {
  if (typeof value === 'string') {
    if (value.startsWith('blob:')) out.add(value);
  } else if (Array.isArray(value)) value.forEach((v) => blobUrls(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => blobUrls(v, out));
  return out;
}

/** Copies `value`, changing every string with `swap`. */
function mapStrings(value: unknown, swap: (s: string) => string): unknown {
  if (typeof value === 'string') return swap(value);
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, swap));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, swap)]));
  return value;
}

/** Several writes and deletes in one transaction. */
async function write(store: 'project' | 'files', act: (s: IDBObjectStore) => void): Promise<void> {
  const d = await open();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(store, 'readwrite');
    act(tx.objectStore(store));
    tx.oncomplete = () => resolve();
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

/** What each record held when it was last written, by reference, so unchanged parts are skipped. */
const written = new Map<string, unknown>();
let oldFormatGone = false;

const pick = <T extends object>(from: T, keys: readonly string[]) => Object.fromEntries(keys.map((k) => [k, (from as Record<string, unknown>)[k]]));

let warned = false;
/** Set once the project is cleared, so leaving the page doesn't save it again. */
let stopped = false;

async function save() {
  if (stopped) return;
  const state = useEditor.getState() as unknown as Record<string, unknown>;
  const changed: [string, unknown][] = [];
  for (const k of EDITOR_KEYS) if (!written.has(part(k)) || written.get(part(k)) !== state[k]) changed.push([part(k), state[k]]);
  const jobs = pick(useJobs.getState(), JOB_KEYS);
  const lastJobs = written.get(JOBS) as Record<string, unknown> | undefined;
  if (!lastJobs || JOB_KEYS.some((k) => lastJobs[k] !== jobs[k])) changed.push([JOBS, jobs]);
  if (!changed.length) return;

  const urls = new Map<string, string>();
  for (const url of blobUrls(changed.map(([, v]) => v))) {
    try {
      const id = await keep(url);
      if (id) urls.set(url, FILE + id);
    } catch (e) {
      // Usually the disk is full. The edit still saves; that file would need importing again.
      if (!warned) useEditor.getState().notify('Couldn’t keep your video in this browser. Your edit is saved.');
      warned = true;
      console.warn('Autosave could not store a file:', e);
    }
  }
  if (stopped) return;
  const meta: Meta = { version: 2, savedAt: Date.now() };
  await write('project', (s) => {
    for (const [key, value] of changed) s.put(mapStrings(value, (v) => urls.get(v) ?? v), key);
    s.put(meta, META);
    if (!oldFormatGone) s.delete('current');
  });
  oldFormatGone = true;
  for (const [key, value] of changed) written.set(key, value);
}

/** Reads the saved project in either format, as `{ editor, jobs }`. */
async function load(): Promise<{ editor: Record<string, unknown>; jobs: Record<string, unknown> } | undefined> {
  const meta = await run<Meta | undefined>('project', 'readonly', (s) => s.get(META));
  if (meta?.version === 2) {
    const editor: Record<string, unknown> = {};
    for (const k of EDITOR_KEYS) {
      const v = await run<unknown>('project', 'readonly', (s) => s.get(part(k)));
      if (v !== undefined) editor[k] = v;
    }
    const jobs = (await run<Record<string, unknown> | undefined>('project', 'readonly', (s) => s.get(JOBS))) ?? {};
    return { editor, jobs };
  }
  const old = await run<Saved | undefined>('project', 'readonly', (s) => s.get('current'));
  return old?.version === 1 ? { editor: old.editor, jobs: old.jobs } : undefined;
}

/**
 * Puts the last saved project back, before the app first draws.
 * Files it can't find are dropped with a note, rather than leaving broken clips behind.
 */
export async function restore() {
  let project: Awaited<ReturnType<typeof load>>;
  try {
    project = await load();
  } catch (e) {
    console.warn('Could not read the saved project:', e);
    return;
  }
  if (!project) return;

  const keys = await run('files', 'readonly', (s) => s.getAllKeys());
  const urls = new Map<string, string>();
  const missing = new Set<string>();
  for (const ref of findFiles(project.editor)) {
    const id = ref.slice(FILE.length);
    const blob = keys.includes(id) ? await run<Blob | undefined>('files', 'readonly', (s) => s.get(id)) : undefined;
    if (!blob) {
      missing.add(ref);
      continue;
    }
    const url = adoptFile(blob instanceof File ? blob : new File([blob], id, { type: blob.type }));
    ids.set(url, id);
    stored.add(id);
    urls.set(ref, url);
  }

  let editor = mapStrings(project.editor, (s) => urls.get(s) ?? s) as Record<string, unknown>;
  if (missing.size) editor = dropMissing(editor, missing);
  useEditor.setState({ ...editor, playing: false, generating: false, selectedId: null, past: [], future: [] });
  useJobs.setState(project.jobs);
  // What was just read is what's on disk: the first save only writes what changes after this.
  const now = useEditor.getState() as unknown as Record<string, unknown>;
  for (const k of EDITOR_KEYS) if (k in editor) written.set(part(k), now[k]);
  if (Object.keys(project.jobs).length) written.set(JOBS, pick(useJobs.getState(), JOB_KEYS));
  if (missing.size) useEditor.getState().notify('Some imported files were cleared by the browser. Import them again.');

  // Files nothing points to any more (removed clips, older imports).
  for (const key of keys) if (typeof key === 'string' && !stored.has(key)) void run('files', 'readwrite', (s) => s.delete(key));
}

function findFiles(value: unknown, out = new Set<string>()) {
  if (typeof value === 'string') {
    if (value.startsWith(FILE)) out.add(value);
  } else if (Array.isArray(value)) value.forEach((v) => findFiles(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => findFiles(v, out));
  return out;
}

/** Takes out clips and media whose file is gone. */
function dropMissing(editor: Record<string, unknown>, missing: Set<string>) {
  const gone = (x: { videoUrl?: string; audioUrl?: string }) => missing.has(x.videoUrl ?? '') || missing.has(x.audioUrl ?? '');
  return {
    ...editor,
    clips: (editor.clips as import('../types').Clip[]).filter((c) => !gone(c))
      .map((c) => c.motion && missing.has(c.motion.url) ? { ...c, motion: undefined } : c),
    media: (editor.media as { videoUrl?: string; audioUrl?: string }[]).filter((m) => !gone(m)),
    proxies: ((editor.proxies ?? []) as { src: string; proxy: string }[]).filter((p) => !missing.has(p.src) && !missing.has(p.proxy)),
  };
}

/** Saves a moment after each change to the project. */
export function startAutosave() {
  let timer = 0;
  let saving = Promise.resolve();
  const later = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      saving = saving.then(save).catch((e) => console.warn('Autosave failed:', e));
    }, WAIT_MS);
  };
  const changed = (a: object, b: object, keys: readonly string[]) => keys.some((k) => (a as Record<string, unknown>)[k] !== (b as Record<string, unknown>)[k]);
  useEditor.subscribe((s, was) => {
    // Playback moves the playhead every frame; it's saved with the next real change, or on leaving.
    if (changed(s, was, CHANGE_KEYS)) later();
  });
  useJobs.subscribe((s, was) => changed(s, was, JOB_KEYS) && later());
  // Catch the playhead and anything still waiting when the tab is hidden or closed.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    clearTimeout(timer);
    saving = saving.then(save).catch((e) => console.warn('Autosave failed:', e));
  });
}

/** Forgets the saved project and its files, for starting over. */
export async function clearSaved() {
  stopped = true;
  await run('project', 'readwrite', (s) => s.clear());
  await run('files', 'readwrite', (s) => s.clear());
  stored.clear();
  ids.clear();
  written.clear();
}
