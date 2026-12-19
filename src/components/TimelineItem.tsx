import { useEffect, useState } from 'react';
import { TRANSITION_TYPES } from '../lib/timeline/schema';
import { useEditor } from '../store/editor';
import { useServerRender } from '../store/serverRender';
import type { Clip } from '../types';

type Sound = { id: string; name: string; duration_s: number; peak_s: number; file_url: string };
let library: Promise<Sound[]> | null = null;
const sounds = () =>
  (library ??= fetch('/api/sfx')
    .then((r) => (r.ok ? r.json() : { sfx: [] }))
    .then((b: { sfx: Sound[] }) => b.sfx)
    .catch(() => []));

/** Settings of a clip loaded from a saved timeline that the editor has no other control for. */
export function TimelineItem({ clip }: { clip: Clip }) {
  const tl = clip.tl;
  if (!tl || tl.kind === 'element') return null;
  const set = (data: Record<string, unknown>, patch: Partial<Clip> = {}) =>
    useEditor.getState().updateClip(clip.id, { ...patch, tl: { kind: tl.kind, data: { ...tl.data, ...data } } });
  return (
    <section className="space-y-3 border-b border-line px-4 py-4">
      <h3 className="text-ui font-medium">Timeline</h3>
      {tl.kind === 'transition' && (
        <label className="flex items-center justify-between gap-3 text-ui">
          Transition
          <select className="field h-9 w-40" value={String(tl.data.type)} onChange={(e) => set({ type: e.target.value }, { name: `${e.target.value} transition` })}>
            {TRANSITION_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      )}
      {tl.kind === 'shot' && (
        <div className="flex gap-4 text-ui">
          {(['pop', 'bw'] as const).map((k) => (
            <label key={k} className="flex items-center gap-2">
              <input type="checkbox" checked={!!tl.data[k]} onChange={(e) => set({ [k]: e.target.checked })} />
              {k === 'pop' ? 'Pop in' : 'Black & white'}
            </label>
          ))}
        </div>
      )}
      {tl.kind === 'sfx' && <SoundPicker clip={clip} onPick={(s) => {
        set({ sfx_id: s.id, offset_ms: Math.round(-s.peak_s * 1000) }, { name: s.name.replace(/\.[^.]+$/, ''), audioUrl: s.file_url, sourceDuration: s.duration_s, duration: Math.min(clip.duration, s.duration_s), inPoint: 0 });
        useServerRender.setState((st) => ({ sfxIds: { ...st.sfxIds, [s.file_url]: s.id } }));
      }} />}
    </section>
  );
}

function SoundPicker({ clip, onPick }: { clip: Clip; onPick: (s: Sound) => void }) {
  const [list, setList] = useState<Sound[] | null>(null);
  useEffect(() => void sounds().then(setList), []);
  const current = String(clip.tl?.data.sfx_id ?? '');
  return (
    <label className="flex items-center justify-between gap-3 text-ui">
      Sound
      <select className="field h-9 w-44" value={current} disabled={!list} onChange={(e) => { const s = list?.find((x) => x.id === e.target.value); if (s) onPick(s); }}>
        {!list?.some((s) => s.id === current) && <option value={current}>{current}</option>}
        {list?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
  );
}
