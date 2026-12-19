import { Download, FolderDown, Save, Server } from 'lucide-react';
import { useState } from 'react';
import { useEditor } from '../store/editor';
import { StylePicker } from './StylePicker';
import { useServerRender, type Analysis, type RenderReport } from '../store/serverRender';

/** Export → "Render on server": progress while the render worker works, then the video, a download and the report. */
export function ServerRender() {
  const state = useServerRender((s) => s.state);
  const analyses = useServerRender((s) => s.analyses);
  const { start, reset } = useServerRender.getState();
  const busy = state.phase === 'preparing' || state.phase === 'rendering';

  return (
    <div className="space-y-2.5 border-t border-line pt-3">
      <p className="flex items-center gap-1.5 text-ui">
        <Server size={14} aria-hidden /> Render on server
      </p>
      <StylePicker />
      <TimelineRow />
      {Object.values(analyses).map((a) => <AnalysisLine key={a.media_id} a={a} />)}
      {state.phase === 'preparing' && <Bar label={state.stage} value={state.progress} />}
      {state.phase === 'rendering' && (
        <Bar label={state.render.status === 'queued' ? 'Waiting for the render worker' : state.render.stage || 'Rendering'} value={state.render.status === 'queued' ? null : state.render.progress / 100} />
      )}
      {state.phase === 'done' && state.render.output_url && (
        <div className="space-y-2">
          <video src={state.render.output_url} controls playsInline className="mx-auto max-h-64 rounded-md bg-black" />
          <a href={`${state.render.output_url}&download=reel-${state.render.type}.mp4`} className="btn-outline h-9 w-full">
            <Download size={14} aria-hidden /> Download {state.render.type} MP4
          </a>
          {state.render.report && <Report report={state.render.report} />}
          {[...state.warnings, ...(state.render.report?.warnings ?? [])].map((w) => (
            <p key={w} className="text-2xs text-secondary">{w}</p>
          ))}
        </div>
      )}
      {state.phase === 'failed' && (
        <p role="alert" className="whitespace-pre-line text-2xs text-secondary">
          {state.message}
        </p>
      )}
      {!busy && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-outline h-9" onClick={() => void start('preview')}>Preview</button>
          <button type="button" className="btn-outline h-9" onClick={() => void start('final')}>Final</button>
        </div>
      )}
      {(state.phase === 'done' || state.phase === 'failed') && (
        <button type="button" className="text-2xs text-secondary underline" onClick={reset}>Clear</button>
      )}
    </div>
  );
}

function Bar({ label, value }: { label: string; value: number | null }) {
  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="flex items-baseline justify-between text-2xs">
        <span>{label}…</span>
        {value !== null && <span className="tnum text-secondary">{Math.round(value * 100)}%</span>}
      </div>
      <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={value === null ? undefined : Math.round(value * 100)} className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <div className={value === null ? 'h-full w-1/3 animate-pulse rounded-full bg-primary' : 'h-full rounded-full bg-primary transition-[width] duration-300'} style={value === null ? undefined : { width: `${value * 100}%` }} />
      </div>
    </div>
  );
}

function Report({ report: r }: { report: RenderReport }) {
  const rows: [string, string][] = [
    ['Length', `${r.duration_s.toFixed(1)} s`],
    ['Size', `${r.resolution} · ${r.fps} fps`],
    ['Loudness', r.integrated_lufs === null ? '–' : `${r.integrated_lufs.toFixed(1)} LUFS`],
    ['True peak', r.true_peak_dbtp === null ? '–' : `${r.true_peak_dbtp.toFixed(1)} dBTP`],
    ['Cuts / min', r.cuts_per_min.toFixed(1)],
    ['Median shot', `${r.median_shot_s.toFixed(2)} s`],
    ['Luma · contrast', `${r.mean_luma.toFixed(2)} · ${r.contrast.toFixed(2)}`],
    ['Saturation · warmth', `${r.saturation.toFixed(2)} · ${r.warmth_rb >= 0 ? '+' : ''}${r.warmth_rb.toFixed(3)}`],
  ];
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-2xs">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-secondary">{k}</dt>
          <dd className="tnum text-right">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The upload's analysis on the server: proxy, transcript, pauses, faces, masks, thumbnails. */
function AnalysisLine({ a }: { a: Analysis }) {
  if (a.status === 'queued' || a.status === 'running') return <Bar label={a.status === 'queued' ? 'Waiting to analyse the video' : `Analysing: ${a.stage || 'starting'}`} value={a.status === 'queued' ? null : a.progress / 100} />;
  if (a.status === 'failed') return <p role="alert" className="text-2xs text-secondary">Analysis failed: {a.error}</p>;
  const parts = [
    a.words !== null ? `${a.words} words${a.language ? ` (${a.language})` : ''}` : 'no transcript',
    a.pauses !== null ? `${a.pauses} pauses` : null,
    a.face_coverage !== null ? `face in ${Math.round(a.face_coverage * 100)}%` : 'no face track',
    a.mask ? 'person masks' : null,
    `${a.thumbnails} thumbnails`,
  ].filter(Boolean);
  return (
    <div className="space-y-0.5">
      <p className="text-2xs">Analysed: {parts.join(' · ')}</p>
      {a.warnings.map((w) => <p key={w} className="text-2xs text-secondary">{w}</p>)}
    </div>
  );
}

/** Load the project's saved timeline into the editor, or save the editor's state as a new version. */
function TimelineRow() {
  const loaded = useServerRender((s) => s.loaded);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const run = async (fn: () => Promise<string | null>) => {
    setBusy(true);
    setMsg(null);
    try {
      setMsg(await fn());
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const { loadTimeline, saveTimeline } = useServerRender.getState();
  return (
    <div className="space-y-1.5">
      <p className="text-2xs text-secondary">
        Timeline {loaded ? `· version ${loaded.version}${loaded.author === 'claude' ? ' (by Claude)' : ''}` : '· not loaded'}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={busy}
          className="btn-outline h-9"
          onClick={() =>
            void run(async () => {
              const w = await loadTimeline();
              useEditor.getState().notify('Saved timeline loaded');
              return w.length ? w.join('\n') : null;
            })
          }
        >
          <FolderDown size={14} aria-hidden /> Load saved
        </button>
        <button type="button" disabled={busy} className="btn-outline h-9" onClick={() => void run(async () => `Saved as version ${await saveTimeline()}.`)}>
          <Save size={14} aria-hidden /> Save version
        </button>
      </div>
      {msg && <p className="whitespace-pre-line text-2xs text-secondary">{msg}</p>}
    </div>
  );
}
