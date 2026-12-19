import { Captions, X } from 'lucide-react';
import { useState } from 'react';
import { cancelTranscribe, LANGUAGES, transcribe } from '../lib/transcribe';
import { privacyNote, useSpeechServer } from '../lib/transcript';
import { useEditor } from '../store/editor';
import { useJobs } from '../store/jobs';
import { IconButton } from './ui/IconButton';
import { Progress } from './ui/Progress';
import { Segmented } from './ui/Segmented';
import { Sheet } from './ui/Sheet';

export function SpeechOptions() {
  const server = useSpeechServer();
  const language = useJobs((s) => s.language);
  const accuracy = useJobs((s) => s.accuracy);
  return (
    <div className="space-y-3">
      <label className="block space-y-1.5">
        <span className="label">Spoken language</span>
        <select value={language} onChange={(e) => useJobs.setState({ language: e.target.value })} className="field h-11">
          {LANGUAGES.map(([id, name]) => <option key={id} value={id} className="bg-panel">{name}</option>)}
        </select>
      </label>
      {language !== 'hinglish' && (
        <div className="space-y-1.5">
          <span className="label">Accuracy</span>
          <Segmented label="Accuracy" value={accuracy} options={['fast', 'better'] as const} names={{ fast: 'Fast', better: 'Better' }}
            onChange={(value) => useJobs.setState({ accuracy: value })} />
        </div>
      )}
      <p className="text-xs leading-relaxed text-secondary">{privacyNote(server, language, accuracy)}</p>
    </div>
  );
}

export function TranscriptionPanel() {
  const job = useJobs((s) => s.captions);
  const clips = useEditor((s) => s.clips);
  const own = clips.some((c) => c.videoUrl || c.audioUrl);
  const replacing = clips.some((c) => c.track === 'text');
  if (!own) return <p className="tile p-3 text-ui text-secondary">Import a video or voiceover to generate captions from speech.</p>;
  return (
    <section className="tile space-y-3 p-3">
      <h3 className="flex items-center gap-2 text-body font-semibold"><Captions size={18} aria-hidden /> Auto captions</h3>
      {job.state === 'running' ? <Progress label={job.stage} value={job.progress} onCancel={cancelTranscribe} /> : (
        <>
          <SpeechOptions />
          {job.state === 'failed' && <p role="alert" className="text-ui text-amber-200">{job.message}</p>}
          {replacing && <p className="text-xs text-secondary">This replaces all captions. You can undo the change.</p>}
          <button type="button" className="btn-primary h-11 w-full" onClick={() => void transcribe()}>
            {job.state === 'failed' ? 'Retry transcription' : replacing ? 'Regenerate captions' : 'Generate captions'}
          </button>
        </>
      )}
    </section>
  );
}

/** Keep progress and errors accessible even when the user closes the text tools. */
export function CaptionStatus() {
  const job = useJobs((s) => s.captions);
  const [open, setOpen] = useState(false);
  if (job.state === 'idle') return null;
  const running = job.state === 'running';
  return (
    <div data-under-sheet className="glass-strong mx-auto flex w-full max-w-lg shrink-0 items-center gap-2 rounded-[20px] px-3 py-2">
      <Captions size={18} aria-hidden className="shrink-0" />
      <div className="min-w-0 flex-1 text-ui" role={running ? 'status' : 'alert'}>
        {running ? (
          <>
            {job.stage}{job.progress !== null && ` · ${Math.round(job.progress * 100)}%`}
            <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/15">
              <div className={job.progress === null ? 'h-full w-1/3 animate-pulse bg-primary' : 'h-full bg-primary'} style={job.progress === null ? undefined : { width: `${job.progress * 100}%` }} />
            </div>
          </>
        ) : <p className="line-clamp-3 break-words">{job.message}</p>}
      </div>
      {running ? <button type="button" className="btn-outline h-10" onClick={cancelTranscribe}>Cancel</button> : (
        <>
          <button type="button" className="btn-outline h-10" onClick={() => setOpen(true)}>Retry</button>
          <IconButton label="Dismiss" icon={X} onClick={() => useJobs.setState({ captions: { state: 'idle' } })} />
          <Sheet label="Captions" open={open} onClose={() => setOpen(false)}>
            <div className="p-4"><TranscriptionPanel /></div>
          </Sheet>
        </>
      )}
    </div>
  );
}
