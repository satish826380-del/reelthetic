import Link from 'next/link';
import { Download, Redo2, Share, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { cancelExport, startExport } from '../lib/exportVideo';
import { ServerRender } from './ServerRender';
import { features } from '../lib/features';
import { href } from '../lib/router';
import { useJobs } from '../store/jobs';
import { useEditor } from '../store/editor';
import type { AspectRatio, Mode } from '../types';
import { AccountMenu } from './AccountMenu';
import { Wordmark } from './Wordmark';
import { IconButton } from './ui/IconButton';
import { Progress } from './ui/Progress';
import { Popover } from './ui/Popover';
import { Segmented } from './ui/Segmented';

const ASPECTS = ['9:16', '1:1', '16:9'] as const satisfies readonly AspectRatio[];
const RESOLUTIONS = ['720p', '1080p', '4K'] as const;
const FRAME_RATES = ['24', '30', '60'] as const;

export function TopBar({ mobile }: { mobile: boolean }) {
  const { set, undo, redo } = useEditor.getState();
  const aspect = useEditor((s) => s.aspect);
  const mode = useEditor((s) => s.mode);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);

  return (
    <header className="glass z-40 grid h-12 shrink-0 grid-cols-[1fr_auto_auto] items-center gap-1 rounded-full pl-4 pr-2 md:h-topbar md:grid-cols-[1fr_auto_1fr] md:gap-4 md:pl-5">
      <div className="flex min-w-0 items-center gap-2">
        <Link href={href('home')} aria-label="Reelthetic home" className="rounded-md text-[21px]">
          <Wordmark short />
        </Link>
        {!mobile && <ProjectName />}
      </div>
      <div data-tour="mode">
        <Segmented<Mode> label="Mode" value={mode} options={['auto', 'edit']} names={{ auto: 'Auto', edit: mobile ? 'Edit' : 'Fine-tune' }} onChange={(m) => set({ mode: m })} />
      </div>
      <div className="flex items-center justify-end gap-1 md:gap-2.5">
        <div className="flex">
          <IconButton icon={Undo2} label="Undo" shortcut="Ctrl+Z" disabled={!canUndo} onClick={undo} />
          {!mobile && <IconButton icon={Redo2} label="Redo" shortcut="Ctrl+Shift+Z" disabled={!canRedo} onClick={redo} />}
        </div>
        <Segmented label="Aspect ratio" value={aspect} options={ASPECTS} onChange={(a) => set({ aspect: a })} className="hidden lg:flex" />
        {/* With the new dashboard, videos are rendered by Claude in the chat, so the editor exports nothing. */}
        {!features.dashboard && <ExportButton compact={mobile} />}
        <AccountMenu />
      </div>
    </header>
  );
}

function ProjectName() {
  const name = useEditor((s) => s.projectName);
  const set = useEditor((s) => s.set);
  const [draft, setDraft] = useState<string | null>(null);
  const value = draft ?? name;
  return (
    <span className="relative inline-grid min-w-[80px] max-w-[220px]">
      {/* Invisible copy sizes the field to its text. */}
      <span aria-hidden className="invisible col-start-1 row-start-1 overflow-hidden whitespace-pre px-2.5 text-body font-medium">
        {value || ' '}
      </span>
      <input
        aria-label="Project name"
        size={1}
        value={value}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          if (draft?.trim()) set({ projectName: draft.trim() });
          setDraft(null);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') setDraft(null);
        }}
        className="col-start-1 row-start-1 h-8 w-full truncate rounded-full bg-transparent px-2.5 text-body text-secondary transition-colors hover:bg-raised focus:bg-raised"
      />
    </span>
  );
}

const PIXELS = { '720p': 720, '1080p': 1080, '4K': 2160 };

function ExportButton({ compact }: { compact: boolean }) {
  const [resolution, setResolution] = useState<(typeof RESOLUTIONS)[number]>('1080p');
  const [fps, setFps] = useState<(typeof FRAME_RATES)[number]>('30');
  const job = useJobs((s) => s.exporting);
  const captioning = useJobs((s) => s.captions.state === 'running');
  const running = job.state === 'running';

  const start = () => {
    const { projectName, aspect, clips, tracks, set } = useEditor.getState();
    set({ playing: false });
    void startExport({ clips, tracks, aspect, quality: PIXELS[resolution], fps: Number(fps), depth: true, startFx: useEditor.getState().startFx }, projectName);
  };

  return (
    <Popover
      label="Export"
      role="dialog"
      width={264}
      trigger={(p) => (
        <button type="button" aria-label={running ? 'Export progress' : 'Export'} className={compact ? 'btn-primary size-9 !px-0' : 'btn-primary h-9'} {...p}>
          {running ? (
            <span className="tnum text-ui">{Math.round(job.progress * 100)}%</span>
          ) : (
            <>
              <Share size={14} aria-hidden />
              {!compact && 'Export'}
            </>
          )}
        </button>
      )}
    >
      {() => (
        <div className="space-y-3 p-2">
          {running ? (
            <>
              <Progress label={job.stage} value={job.progress} onCancel={cancelExport} />
              <p className="text-2xs text-secondary">Keep this tab open. You can carry on editing.</p>
            </>
          ) : (
            <>
              {job.state === 'done' && (
                <div className="space-y-2 border-b border-line pb-3">
                  <p className="text-ui">
                    Your video is ready <span className="tnum text-secondary">({(job.size / 1e6).toFixed(1)} MB)</span>
                  </p>
                  <a href={job.url} download={job.name} className="btn-outline h-9 w-full">
                    <Download size={14} aria-hidden /> Save it again
                  </a>
                </div>
              )}
              <div className="space-y-1.5">
                <span className="label">Resolution</span>
                <Segmented label="Resolution" value={resolution} options={RESOLUTIONS} onChange={setResolution} />
              </div>
              <div className="space-y-1.5">
                <span className="label">Frames per second</span>
                <Segmented label="Frames per second" value={fps} options={FRAME_RATES} onChange={setFps} />
              </div>
              <button type="button" className="btn-primary w-full" disabled={captioning} onClick={start}>
                {captioning ? 'Waiting for captions…' : 'Export MP4'}
              </button>
              {job.state === 'failed' && <p role="alert" className="text-ui">{job.message}</p>}
              <ServerRender />
            </>
          )}
        </div>
      )}
    </Popover>
  );
}
