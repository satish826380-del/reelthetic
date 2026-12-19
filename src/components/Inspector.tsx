import { AnimatePresence, motion } from 'framer-motion';
import { AudioLines, Diamond, Film, RotateCcw, Scissors, Type, X, Zap, type LucideIcon } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import { retext } from '../lib/captions';
import { identity, keyframeNear, transformAt } from '../lib/clips';
import { cx, timecode } from '../lib/utils';
import { useDuration, useEditor, useSelectedClip } from '../store/editor';
import type { Clip, TrackType } from '../types';
import { CaptionAdjustments, CaptionControls, CaptionLayerControls } from './CaptionStyles';
import { useJobs } from '../store/jobs';
import { IconButton } from './ui/IconButton';
import { NumberInput, SliderRow } from './ui/Slider';
import { Segmented } from './ui/Segmented';
import { TimelineItem } from './TimelineItem';

const ICONS: Record<TrackType, LucideIcon> = { video: Film, text: Type, audio: AudioLines, fx: Zap };
const KINDS: Record<TrackType, string> = { video: 'Video', text: 'Caption', audio: 'Music', fx: 'Sound effect' };

/** True while a caption is selected: its settings then open beside the video by themselves. */
const useCaptionPicked = () => useEditor((s) => s.mode === 'edit' && s.clips.some((c) => c.id === s.selectedId && c.track === 'text'));

/** Closes the panel; for a caption that also means letting go of it, or it would just open again. */
function close() {
  const { set, select, clips, selectedId } = useEditor.getState();
  set({ inspectorOpen: false });
  if (clips.some((c) => c.id === selectedId && c.track === 'text')) select(null);
}

export function Inspector({ compact }: { compact: boolean }) {
  const asked = useEditor((s) => s.inspectorOpen);
  const picked = useCaptionPicked();
  const open = asked || picked;

  if (!compact)
    return (
      <aside aria-label="Inspector" className="glass w-inspector shrink-0 overflow-hidden rounded-panel">
        <div className="h-full overflow-y-auto">
          <InspectorBody />
        </div>
      </aside>
    );

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          aria-label="Inspector"
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 12 }}
          className="glass-strong !absolute inset-y-0 right-0 z-30 w-inspector overflow-hidden rounded-panel"
        >
          <div className="h-full overflow-y-auto">
            <InspectorBody compact />
          </div>
          <IconButton icon={X} label="Close clip settings" onClick={close} className="!absolute right-3 top-3 z-10 bg-panel" />
        </motion.aside>
      )}
    </AnimatePresence>
  );
}

export function InspectorBody({ compact = false }: { compact?: boolean }) {
  const clip = useSelectedClip();
  if (clip?.track === 'text') return <CaptionInspector clip={clip} compact={compact} />;
  return <div key={clip?.id ?? 'none'}>{clip ? <ClipProperties clip={clip} /> : <NothingSelected />}</div>;
}

function CaptionInspector({ clip, compact }: { clip: Clip; compact: boolean }) {
  const tab = useEditor((s) => s.captionTab);
  const locked = useEditor((s) => s.tracks.find((t) => t.id === 'text')?.locked);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="shrink-0 border-b border-line px-3 pt-3 pb-1">
        <Segmented
          label="Caption tools"
          options={['Text', 'Styles', 'Adjust'] as const}
          value={tab}
          onChange={(captionTab) => useEditor.setState({ captionTab })}
          className={cx('[&_button]:min-h-9', compact && 'mr-11')}
        />
        <fieldset disabled={locked} className="mt-1 min-w-0 disabled:opacity-50">
          <CaptionLayerControls clip={clip} />
        </fieldset>
        {locked && <p className="pb-1 text-ui text-secondary">Unlock the captions track to edit.</p>}
      </div>
      <div key={`${clip.id}:${tab}`} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <fieldset disabled={locked} className="min-w-0 disabled:opacity-50">
          {tab === 'Text' && <CaptionWords clip={clip} />}
          {tab === 'Styles' && <div className="p-4"><CaptionControls selected={clip} /></div>}
          {tab === 'Adjust' && (
            <>
              <CaptionSection clip={clip} />
              <TransformSection clip={clip} />
            </>
          )}
        </fieldset>
      </div>
    </div>
  );
}

function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="space-y-3 border-b border-line px-4 py-4 last:border-0">
      <div className="flex h-6 items-center justify-between">
        <h3 className="text-ui font-medium">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function ClipProperties({ clip }: { clip: Clip }) {
  const { updateClip, setSpeed } = useEditor.getState();
  const isLocked = useEditor((s) => !!s.tracks.find((t) => t.id === clip.track)?.locked);
  const Icon = ICONS[clip.track];

  return (
    <fieldset disabled={isLocked} className="min-w-0 disabled:[&_section]:opacity-50">
      <header className="border-b border-line px-4 py-4">
        <div className="flex items-center gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-button border border-line bg-raised text-secondary shadow-inset">
            <Icon size={16} strokeWidth={1.75} aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-body font-semibold tracking-heading">{clip.name}</h2>
            <p className="tnum text-ui text-secondary">
              {KINDS[clip.track]}, {clip.duration.toFixed(2)}s{isLocked && ', locked'}
            </p>
          </div>
        </div>
      </header>

      <TimelineItem clip={clip} />
      {clip.track === 'video' && <TransformSection clip={clip} />}
      <Section title="Playback">
        <SliderRow label="Speed" unit="×" value={clip.speed} min={0.25} max={4} step={0.05} onChange={(v) => setSpeed(clip.id, v)} />
        <SliderRow label="Volume" unit="%" value={clip.volume * 100} min={0} max={100} step={1} onChange={(v) => updateClip(clip.id, { volume: v / 100 })} />
      </Section>
    </fieldset>
  );
}

function TransformSection({ clip }: { clip: Clip }) {
  const { setTransform, toggleKeyframe, updateClip, seek, transformCaptions } = useEditor.getState();
  // While playing, the numbers hold still rather than redraw every frame.
  const now = useEditor((s) => (s.playing ? null : s.playhead));
  const held = useRef(clip.start);
  if (now !== null) held.current = now;
  const local = held.current - clip.start;
  const every = useJobs((s) => s.captionScope === 'all') && clip.track === 'text';
  const inside = local >= 0 && local <= clip.duration;
  const t = transformAt(clip, Math.min(Math.max(local, 0), clip.duration));
  const onKeyframe = inside && !!keyframeNear(clip, local);
  const change = (patch: Partial<typeof t>) => (every ? transformCaptions(patch) : setTransform(clip.id, patch));

  return (
    <Section
      title="Transform"
      action={
        <span className="flex">
          <IconButton
            size="sm"
            icon={RotateCcw}
            label="Reset transform"
            onClick={() => (every ? transformCaptions(identity) : updateClip(clip.id, { keyframes: [], transform: identity }))}
          />
          <button
            type="button"
            aria-label={onKeyframe ? 'Remove keyframe' : 'Add keyframe'}
            title={onKeyframe ? 'Remove keyframe' : 'Add keyframe at playhead'}
            disabled={!inside}
            onClick={() => toggleKeyframe(clip.id)}
            className={cx('grid size-6 place-items-center rounded-button transition-colors hover:bg-raised disabled:opacity-35', onKeyframe ? 'text-primary' : 'text-secondary hover:text-primary')}
          >
            <Diamond size={13} fill={onKeyframe ? 'currentColor' : 'none'} aria-hidden />
          </button>
        </span>
      }
    >
      <div className="grid grid-cols-[64px_1fr_1fr] items-center gap-2.5">
        <span className="label">Position</span>
        <NumberInput label="Position X" unit="x" value={t.x} min={-100} max={100} step={1} onChange={(x) => change({ x })} />
        <NumberInput label="Position Y" unit="y" value={t.y} min={-100} max={100} step={1} onChange={(y) => change({ y })} />
      </div>
      <SliderRow label="Scale" unit="%" value={t.scale * 100} min={10} max={300} step={1} onChange={(v) => change({ scale: v / 100 })} />
      <SliderRow label="Rotation" unit="°" value={t.rotation} min={-180} max={180} step={1} onChange={(rotation) => change({ rotation })} />
      <SliderRow label="Opacity" unit="%" value={t.opacity * 100} min={0} max={100} step={1} onChange={(v) => change({ opacity: v / 100 })} />
      {clip.keyframes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="label mr-1">Keyframes</span>
          {clip.keyframes
            .filter((k) => k.t >= 0 && k.t <= clip.duration)
            .map((k) => (
              <button
                key={k.t}
                type="button"
                onClick={() => seek(clip.start + k.t)}
                className="tnum rounded-md border border-line bg-raised px-1.5 py-0.5 text-2xs text-secondary transition-colors hover:bg-hover hover:text-primary"
              >
                {k.t.toFixed(2)}s
              </button>
            ))}
        </div>
      )}
    </Section>
  );
}

function CaptionWords({ clip }: { clip: Clip }) {
  const { updateClip, cutCaption } = useEditor.getState();
  return (
    <Section title="Caption" action={<span className="tnum text-ui text-secondary">{clip.duration.toFixed(2)}s</span>}>
      <textarea
        aria-label="Caption text"
        rows={2}
        value={clip.text}
        onFocus={() => useEditor.setState({ playing: false })}
        onChange={(e) => updateClip(clip.id, { text: e.target.value, words: retext(clip.words, e.target.value) })}
        className="field resize-none py-2"
      />
      <p className="text-xs text-secondary">Words change only here. Use *stars* to highlight a word.</p>
      <button type="button" className="btn-outline h-10 w-full" onClick={() => cutCaption(clip.id)}>
        <Scissors size={15} aria-hidden /> Cut video &amp; caption
      </button>
    </Section>
  );
}

function CaptionSection({ clip }: { clip: Clip }) {
  const { styleCaptions, notify } = useEditor.getState();
  const many = useEditor((s) => s.clips.filter((c) => c.track === 'text').length > 1);
  return (
    <section className="space-y-3 border-b border-line p-4">
      <CaptionAdjustments clip={clip} />
      {many && (
        <button
          type="button"
          className="btn-outline h-9 w-full"
          onClick={() => {
            const { captionStyle, color, layer, transform } = clip;
            styleCaptions({ captionStyle, color, layer, transform });
            useJobs.setState({ captionScope: 'all' });
            notify('Formatting applied to every caption');
          }}
        >
          Apply this look to all captions
        </button>
      )}
    </section>
  );
}

const SHORTCUTS = [
  ['Play or pause', 'Space'],
  ['Split at playhead', 'S'],
  ['Select / razor tool', 'V / C'],
  ['Remove clip', 'Del'],
  ['Undo', 'Ctrl Z'],
  ['Zoom timeline', '+ / −'],
  ['Step a frame', '← / →'],
];

function NothingSelected() {
  const aspect = useEditor((s) => s.aspect);
  const count = useEditor((s) => s.clips.length);
  const total = useDuration();
  return (
    <>
      <header className="border-b border-line px-4 py-4">
        <h2 className="text-body font-semibold tracking-heading">Project</h2>
        <p className="mt-1 text-ui text-secondary">Select a clip to edit it.</p>
        <dl className="mt-4 space-y-2 text-ui">
          {[['Length', timecode(total)], ['Aspect ratio', aspect], ['Clips', String(count)]].map(([k, v]) => (
            <div key={k} className="flex justify-between">
              <dt className="text-secondary">{k}</dt>
              <dd className="tnum">{v}</dd>
            </div>
          ))}
        </dl>
      </header>
      <Section title="Shortcuts">
        <dl className="space-y-2 text-ui">
          {SHORTCUTS.map(([k, v]) => (
            <div key={k} className="flex items-center justify-between">
              <dt className="text-secondary">{k}</dt>
              <dd>
                <kbd className="rounded-md border border-line bg-raised px-1.5 py-0.5 font-sans text-2xs shadow-inset">{v}</kbd>
              </dd>
            </div>
          ))}
        </dl>
      </Section>
    </>
  );
}
