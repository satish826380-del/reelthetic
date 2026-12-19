import { Check, Plus, Trash2, WandSparkles, X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { importFiles } from '../../lib/importFiles';
import { ACCEPT } from '../../lib/upload';
import { cx, shortTime } from '../../lib/utils';
import { SpeechOptions } from '../SpeechOptions';
import { LONGEST_REEL, useEditor } from '../../store/editor';
import { useJobs } from '../../store/jobs';
import type { AspectRatio, CaptionStyle, MediaItem, Reference } from '../../types';
import { CaptionStyles } from '../CaptionStyles';
import { Footage } from '../Footage';
import { ReferenceLoop } from '../ReferenceLoop';
import { AddReference } from '../sidebar/ReferenceTab';
import { Segmented } from '../ui/Segmented';
import { Sheet } from '../ui/Sheet';
import { Switch } from '../ui/Switch';

const LENGTHS = ['10', '15', '20', '30'] as const;
const LENGTH_NAMES = { '10': '10s', '15': '15s', '20': '20s', '30': '30s' };
const OPTIONS = [
  ['captions', 'Captions'],
  ['beats', 'Cuts on the beat'],
  ['zooms', 'Zooms'],
  ['sfx', 'Sound effects'],
] as const;

/** Everything the auto-editor needs to know. `onDone` lets a sheet close itself. */
export function BriefPanel({ onDone, showFormat }: { onDone?: () => void; showFormat?: boolean }) {
  const media = useEditor((s) => s.media);
  const excluded = useEditor((s) => s.excluded);
  const references = useEditor((s) => s.references);
  const length = useEditor((s) => s.length);
  const options = useEditor((s) => s.options);
  const aspect = useEditor((s) => s.aspect);
  const { set } = useEditor.getState();
  const footage = media.filter((m) => m.kind === 'video');
  const used = footage.filter((m) => !excluded.includes(m.id)).length;
  const own = footage.filter((m) => m.videoUrl && !excluded.includes(m.id));
  const ownUsed = own.length > 0;
  const ownLength = own.reduce((n, m) => n + m.duration, 0);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto p-4">
        <Block title="Your footage" note={`${used} of ${footage.length} clips`}>
          <div className="grid grid-cols-4 gap-2">
            <AddFootage />
            {footage.map((m) => (
              <FootageTile key={m.id} item={m} on={!excluded.includes(m.id)} />
            ))}
          </div>
        </Block>

        <Block title="Match the style of">
          <ReferencePicker references={references} />
        </Block>

        <Block title="Length">
          {ownUsed ? (
            <p className="text-ui text-secondary">
              Your whole video, {shortTime(Math.min(LONGEST_REEL, ownLength))}
              {ownLength > LONGEST_REEL ? ` (the first ${shortTime(LONGEST_REEL)}; reels go up to that)` : ''}.
            </p>
          ) : (
            <Segmented label="Length" value={String(length) as (typeof LENGTHS)[number]} options={LENGTHS} names={LENGTH_NAMES} onChange={(v) => set({ length: Number(v) })} />
          )}
        </Block>

        {showFormat && (
          <Block title="Format">
            <Segmented<AspectRatio> label="Format" value={aspect} options={['9:16', '1:1', '16:9']} onChange={(a) => set({ aspect: a })} />
          </Block>
        )}

        <Block title="Add for me">
          <div className="-mt-1">
            {OPTIONS.map(([key, name]) => (
              <Switch key={key} label={name} checked={options[key]} onChange={(v) => set({ options: { ...options, [key]: v } })} />
            ))}
          </div>
          {options.captions && ownUsed && <p className="text-ui text-secondary">Captions come from what’s said in your video. You pick the language and style next.</p>}
        </Block>
      </div>
      <div className="sticky bottom-0 z-10 shrink-0 border-t border-line p-4 backdrop-blur-xl">
        <MakeButton onDone={onDone} />
      </div>
    </div>
  );
}

export function MakeButton({ onDone, className }: { onDone?: () => void; className?: string }) {
  const busy = useEditor((s) => s.generating);
  const transcribing = useJobs((s) => s.captions.state === 'running');
  const empty = useEditor((s) => !s.media.some((m) => m.kind === 'video' && !s.excluded.includes(m.id)));
  // Captions from speech need a language and a look, so those are asked for first.
  const asks = useEditor((s) => s.options.captions && s.media.some((m) => m.videoUrl && !s.excluded.includes(m.id)));
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      <button
        type="button"
        data-tour="make"
        disabled={busy || empty || transcribing}
        onClick={() => {
          if (asks) return setChoosing(true);
          useEditor.getState().generate();
          onDone?.();
        }}
        className={cx('btn-primary h-12 w-full min-w-0 !shrink !text-[14px] !font-semibold tracking-heading', className)}
      >
        <WandSparkles size={16} aria-hidden />
        {busy ? 'Making reel…' : empty ? 'Pick a clip' : 'Make my reel'}
      </button>
      <Sheet open={choosing} label="Captions" onClose={() => setChoosing(false)}>
        <CaptionChoice
          onMake={(look) => {
            setChoosing(false);
            useEditor.getState().generate(look);
            onDone?.();
          }}
        />
      </Sheet>
    </>
  );
}

/** Asked before a reel is made from someone's own video: what they speak, and how the captions look. */
function CaptionChoice({ onMake }: { onMake: (look: { style: CaptionStyle; color?: string } | null) => void }) {
  const was = useEditor((s) => s.clips.find((c) => c.track === 'text'));
  const [style, setStyle] = useState<CaptionStyle>(was?.captionStyle ?? 'subtitle');
  const [color, setColor] = useState(was?.color);
  return (
    <div className="flex min-h-0 flex-col">
      <div className="space-y-5 px-4 pb-4">
        <SpeechOptions />
        <CaptionStyles value={style} color={color} onPick={setStyle} onColor={setColor} />
      </div>
      <div className="sticky bottom-0 flex gap-2 border-t border-line bg-panel/95 p-3">
        <button type="button" className="btn-outline h-11 flex-1 !px-2" onClick={() => onMake(null)}>
          No captions
        </button>
        <button type="button" className="btn-primary h-11 flex-[2] !px-2 !font-semibold" onClick={() => onMake({ style, color })}>
          <WandSparkles size={16} aria-hidden /> Make my reel
        </button>
      </div>
    </div>
  );
}

function Block({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-baseline justify-between">
        <h2 className="text-body font-semibold tracking-heading">{title}</h2>
        {note && <span className="tnum text-ui text-secondary">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function FootageTile({ item, on }: { item: MediaItem; on: boolean }) {
  const toggle = useEditor((s) => s.toggleFootage);
  const used = useEditor((s) => s.clips.some((c) => !!item.videoUrl && c.videoUrl === item.videoUrl));
  const busy = useEditor((s) => s.generating);
  const [asking, setAsking] = useState(false);
  return (
    <div className="group relative aspect-[3/4]">
      <button
        type="button"
        aria-pressed={on}
        aria-label={`Use ${item.name}`}
        title={item.name}
        onClick={() => toggle(item.id)}
        className={cx('relative size-full overflow-hidden rounded-[12px] border transition-[opacity,border-color,transform] active:scale-95', on ? 'border-white/50' : 'border-line opacity-40 hover:opacity-70')}
      >
        {item.scene ? <Footage scene={item.scene} time={2} width={90} height={120} /> : <img src={item.poster} alt="" className="size-full object-cover" />}
        {on && (
          <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-primary text-bg">
            <Check size={11} strokeWidth={3} aria-hidden />
          </span>
        )}
        <span className="tnum absolute bottom-1 left-1 rounded-full bg-black/70 px-1.5 text-[10px] leading-4">{shortTime(item.duration)}</span>
      </button>
      {/* Only the user's own videos can go; the samples are always there to try. */}
      {item.videoUrl && !busy && (
        <button
          type="button"
          aria-label={`Delete ${item.name}`}
          title="Delete"
          onClick={() => setAsking(true)}
          className="absolute left-1 top-1 grid size-6 place-items-center rounded-full bg-black/65 text-white opacity-0 backdrop-blur transition-opacity hover:bg-black/85 focus-visible:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-100"
        >
          <Trash2 size={12} aria-hidden />
        </button>
      )}
      {asking && (
        <div role="alertdialog" aria-label={`Delete ${item.name}?`} className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 rounded-[12px] bg-black/85 p-1.5 text-center backdrop-blur-sm">
          <p className="text-[11px] font-medium leading-tight">{used ? 'Delete it and its shots?' : 'Delete this video?'}</p>
          <div className="flex w-full gap-1">
            <button type="button" autoFocus aria-label="Keep it" className="btn-outline h-7 flex-1 !px-0" onClick={() => setAsking(false)}>
              <X size={13} aria-hidden />
            </button>
            <button type="button" aria-label="Delete" className="btn-primary h-7 flex-1 !px-0" onClick={() => useEditor.getState().removeMedia(item.id)}>
              <Trash2 size={13} aria-hidden />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function AddFootage({ compact = false }: { compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void importFiles([...e.dataTransfer.files]);
        }}
        className={compact
          ? 'glass flex h-12 shrink-0 items-center justify-center gap-1 rounded-full px-3 text-ui font-medium'
          : 'tile flex aspect-[3/4] flex-col items-center justify-center gap-1 !rounded-[12px] text-ui text-secondary hover:bg-hover hover:text-primary'}
      >
        <Plus size={18} aria-hidden />
        Import
      </button>
      <input
        ref={input}
        type="file"
        accept={ACCEPT}
        multiple
        hidden
        onChange={(e) => {
          void importFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
    </>
  );
}

function ReferencePicker({ references }: { references: Reference[] }) {
  const activeId = useEditor((s) => s.activeRefId);
  const set = useEditor((s) => s.set);
  const active = references.find((r) => r.id === activeId);
  return (
    <div className="space-y-2.5">
      {references.length > 0 ? (
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-0.5">
          {references.map((r) => (
            <ReferenceTile key={r.id} reference={r} active={r.id === activeId} onPick={() => set({ activeRefId: r.id === activeId ? null : r.id })} />
          ))}
        </div>
      ) : (
        <p className="text-ui text-secondary">Add a reel you love — we’ll match its style.</p>
      )}
      {active ? (
        <p className="text-ui text-secondary">
          <span className="text-primary">{active.title}</span> {active.tags.join(', ')}, {active.pace} cuts per 10s
        </p>
      ) : (
        references.length > 0 && <p className="text-ui text-secondary">Pick a reel to copy its pace, captions and transitions.</p>
      )}
      <AddReference />
    </div>
  );
}

function ReferenceTile({ reference, active, onPick }: { reference: Reference; active: boolean; onPick: () => void }) {
  const [hover, setHover] = useState(false);
  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={`Match ${reference.title}`}
      onClick={onPick}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      className={cx('relative aspect-[9/16] w-[76px] shrink-0 overflow-hidden rounded-[14px] border transition-[border-color,transform] active:scale-95', active ? 'border-primary' : 'border-line hover:border-white/40')}
    >
      <ReferenceLoop reference={reference} playing={hover} />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 px-1.5 pb-1.5 pt-6 text-left text-[10.5px] font-medium leading-tight">{reference.title}</span>
      {active && (
        <span className="absolute right-1 top-1 grid size-4 place-items-center rounded-full bg-primary text-bg">
          <Check size={11} strokeWidth={3} aria-hidden />
        </span>
      )}
    </button>
  );
}
