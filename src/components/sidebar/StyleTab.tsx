import { Check, Clapperboard, LoaderCircle, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { MOTION_STYLES, type MotionStyle } from '../../lib/motionStyles';
import { fileFor } from '../../lib/upload';
import { cx } from '../../lib/utils';
import { useEditor } from '../../store/editor';
import { STAGE_LABELS, useMotion, type MotionLanguage } from '../../store/motion';
import { Segmented } from '../ui/Segmented';

const styles = Object.keys(MOTION_STYLES) as MotionStyle[];

export function StyleTab() {
  const clips = useEditor((s) => s.clips);
  const selected = useEditor((s) => s.selectedId);
  const locked = useEditor((s) => s.tracks.some((t) => t.id === 'video' && t.locked));
  const { job, language, start, clear, setLanguage } = useMotion();
  const [chosen, choose] = useState<MotionStyle | null>(null);
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setAnimate(!media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  const [target, setTarget] = useState('');
  const sources = new Map(clips.flatMap((c) => c.track === 'video' && c.videoUrl && fileFor(c.videoUrl) ? [[c.videoUrl, c] as const] : []));
  const selectedUrl = clips.find((c) => c.id === selected)?.videoUrl;
  const url = job?.source || (target && sources.has(target) && target) || (selectedUrl && sources.has(selectedUrl) && selectedUrl) || [...sources.keys()][0];
  const clip = sources.get(url);
  const current = clip?.motion?.style;
  const style = chosen ?? current ?? styles[0];
  const busy = job && job.stage !== 'done' && job.stage !== 'failed';
  return (
    <section aria-label="Motion graphics" className="space-y-3">
      <h3 className="flex items-center gap-2 text-body font-semibold"><Clapperboard size={17} /> Motion graphics</h3>
      {!busy && clip?.motion?.showCaptions !== undefined && (
        <label className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white/5 px-3 text-ui">
          Captions during highlights
          <input type="checkbox" className="size-5 accent-white" disabled={locked} checked={clip.motion.showCaptions}
            onChange={(event) => clip.motion && useEditor.getState().applyMotion(url, { ...clip.motion, showCaptions: event.target.checked })} />
        </label>
      )}
      {job ? (
        <div className="space-y-3" aria-live="polite">
          <div className="flex items-center gap-3">
            <img src={'/motion/' + job.style + '.jpg'} alt="" className="w-16 shrink-0 rounded-xl" />
            <div className="min-w-0">
              <p className="text-ui font-semibold">{MOTION_STYLES[job.style]}</p>
              <p className="truncate text-xs text-secondary">{job.fileName}</p>
              <p className="mt-2 flex items-center gap-1 text-ui">
                {busy && <LoaderCircle size={14} className="animate-spin" />}
                {STAGE_LABELS[job.stage]} {busy && Math.round(job.progress * 100) + '%'}
              </p>
            </div>
          </div>
          {busy && <>
            <progress aria-label="Rendering progress" className="h-1.5 w-full accent-white" value={job.progress} max={1} />
            <p className="text-ui text-secondary">Keep this tab open. The preview will update automatically.</p>
          </>}
          {job.error && <p role="alert" className="text-ui text-rose-300">{job.error}</p>}
          {job.stage === 'done' && <>
            {!job.error && <p className="text-ui">{job.effects} animated {job.effects === 1 ? 'highlight' : 'highlights'} in the source video. Use Export for the edited timeline.</p>}
            {job.fallback && <p className="text-xs text-secondary">Used transcript timing for this template.</p>}
            <a className="btn-outline h-10 w-full" href={'/api/mg/jobs/' + job.id + '/video?download=1'}>Download uncut video without captions</a>
          </>}
          {!busy && <button type="button" className="btn-primary h-10 w-full" onClick={clear}>Back to templates</button>}
        </div>
      ) : (
        <>
          {sources.size > 1 && <select className="field truncate" aria-label="Video for motion graphics" value={url} onChange={(e) => setTarget(e.target.value)}>
            {[...sources].map(([id, c]) => <option className="bg-panel" key={id} value={id}>{c.name}</option>)}
          </select>}
          <p className="text-ui text-secondary">{locked ? 'Unlock the video track first.' : clip ? 'Applies to all shots from ' + clip.name + '.' : 'Import a video with speech to apply a template.'}</p>
          <Segmented<MotionLanguage> label="Spoken language" value={language} options={['auto', 'hi', 'en']} names={{ auto: 'Detect', hi: 'Hindi', en: 'English' }} onChange={setLanguage} />
          <div className="sticky top-0 z-10 rounded-full bg-panel py-1">
            <button type="button" className="btn-primary h-11 w-full" disabled={!clip || locked}
              onClick={() => clip && start(url, clip.sourceDuration ?? clip.duration, style)}>
              <Sparkles size={15} /> Apply {MOTION_STYLES[style]}
            </button>
          </div>
          {current && <button type="button" disabled={locked} className="btn-outline h-10 w-full" onClick={() => useEditor.getState().applyMotion(url)}>Remove {MOTION_STYLES[current]}</button>}
          <div className="grid grid-cols-2 gap-2.5">
            {styles.map((id) => (
              <button type="button" key={id} aria-pressed={style === id} onClick={() => choose(id)}
                className={cx('relative overflow-hidden rounded-2xl border bg-black/30 text-left', style === id ? 'border-white ring-1 ring-white' : 'border-line hover:border-white/50')}>
                {style === id && animate
                  ? <video muted playsInline autoPlay loop aria-hidden="true" className="pointer-events-none aspect-[432/340] w-full" poster={'/motion/' + id + '.jpg'} src={'/motion/' + id + '.mp4'} />
                  : <img className="aspect-[432/340] w-full" loading="lazy" src={'/motion/' + id + '.jpg'} alt="" />}
                {style === id && <span className="absolute right-1.5 top-1.5 grid size-5 place-items-center rounded-full bg-white text-black"><Check size={13} strokeWidth={3} /></span>}
                <span className="block truncate px-2 py-2 text-center text-xs font-medium">{MOTION_STYLES[id]}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
