import { Check, Clapperboard, Palette, Scissors, SlidersHorizontal, SquareSplitHorizontal, Trash2, Type, type LucideIcon } from 'lucide-react';
import { PhoneTimeline } from './timeline/PhoneTimeline';
import { CutRange } from './timeline/CutRange';
import { CaptionScope } from './CaptionStyles';
import { useEffect, useState } from 'react';
import { cx } from '../lib/utils';
import { useEditor } from '../store/editor';
import type { SidebarTab } from '../types';
import { AskField } from './auto/Ask';
import { AddFootage, BriefPanel, MakeButton } from './auto/BriefPanel';
import { InspectorBody } from './Inspector';
import { Panel, TABS } from './sidebar/Sidebar';
import { Sheet } from './ui/Sheet';

/** Auto mode below desktop: the brief in a sheet, and one big button. `inline` fits the request field in the same row. */
export function AutoDock({ inline }: { inline: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <nav aria-label="Reel" className="flex shrink-0 gap-1.5">
      {!inline && <AddFootage compact />}
      <button type="button" data-tour="brief" onClick={() => setOpen(true)} className="glass flex h-12 shrink-0 items-center gap-1 rounded-full px-3 text-ui font-medium active:scale-[0.97]">
        <Clapperboard size={16} aria-hidden /> Brief
      </button>
      {inline && <AskField reply />}
      <MakeButton className={inline ? '!w-auto px-6' : '!px-2 max-[359px]:!text-ui'} />
      <Sheet open={open} label="Brief" onClose={() => setOpen(false)}>
        <BriefPanel showFormat onDone={() => setOpen(false)} />
      </Sheet>
    </nav>
  );
}

/** Fine-tune on phones: things to add, or, with a clip selected, things to do to it. */
export function EditDock() {
  const clips = useEditor((s) => s.clips);
  const [cutting, setCutting] = useState<typeof clips | null>(null);
  const hasVideo = clips.some((c) => c.track === 'video');
  const [sheet, setSheet] = useState<SidebarTab | 'adjust' | null>(null);
  const selected = useEditor((s) => s.selectedId);
  const caption = !!selected && clips.some((c) => c.id === selected && c.track === 'text');
  const { set, select, splitAtPlayhead, removeClip } = useEditor.getState();
  const library = sheet === 'adjust' ? null : sheet;
  useEffect(() => {
    if (cutting && cutting !== clips) setCutting(null);
  }, [clips, cutting]);
  useEffect(() => {
    if (!selected && sheet === 'adjust') setSheet(null);
  }, [selected, sheet]);
  const openSettings = (captionTab: 'Text' | 'Styles' | 'Adjust') => {
    if (caption) set({ captionTab });
    setSheet('adjust');
  };

  if (cutting === clips && hasVideo) return <CutRange onClose={() => setCutting(null)} />;
  return (
    <>
    <div className="flex shrink-0 items-center gap-2">
      {hasVideo && <button type="button" aria-label="Cut range" className={cx("flex h-10 items-center justify-center gap-1.5 rounded-full bg-white px-3 text-xs font-semibold text-black active:scale-95", caption && 'max-[389px]:px-2')} onClick={() => {
        set({ playing: false });
        setCutting(clips);
      }}>
        <Scissors size={15} aria-hidden /> <span>Cut<span className={caption ? 'max-[389px]:hidden' : ''}> range</span></span>
      </button>}
      {caption && hasVideo && <button type="button" className="flex h-10 items-center gap-1 rounded-full border border-line px-2 text-xs font-medium" onClick={() => setSheet('reference')}>
        <Clapperboard size={15} aria-hidden className="max-[389px]:hidden" /> Style
      </button>}
      {caption ? <CaptionScope /> : hasVideo && <span className="ml-auto text-xs text-secondary">Swipe to scrub · Pinch to zoom</span>}
    </div>
    <PhoneTimeline />
    <nav aria-label="Tools" className="glass flex shrink-0 items-center rounded-[22px] p-1">
      {selected ? (
        <>
          <DockButton icon={Check} label="Done" strong onClick={() => select(null)} />
          {!caption && hasVideo && <DockButton icon={Clapperboard} label="Style" onClick={() => setSheet('reference')} />}
          <DockButton icon={caption ? Type : SlidersHorizontal} label={caption ? 'Edit text' : 'Adjust'} onClick={() => openSettings('Text')} />
          {caption && <DockButton icon={Palette} label="Fonts" onClick={() => openSettings('Styles')} />}
          {caption && <DockButton icon={SlidersHorizontal} label="Adjust" onClick={() => openSettings('Adjust')} />}
          <DockButton icon={SquareSplitHorizontal} label="Split" onClick={splitAtPlayhead} />
          <DockButton icon={Trash2} label="Delete" onClick={() => removeClip(selected)} />
        </>
      ) : TABS.map((t) => (
        <DockButton key={t.id} icon={t.icon} label={t.name} onClick={() => { set({ tab: t.id }); setSheet(t.id); }} />
      ))}
      <Sheet open={sheet !== null} label={TABS.find((t) => t.id === library)?.name ?? (caption ? 'Edit caption' : 'Adjust')} onClose={() => setSheet(null)}>
        {sheet === 'adjust' ? <InspectorBody /> : library && <Panel tab={library} />}
      </Sheet>
    </nav>
    </>
  );
}

function DockButton({ icon: Icon, label, onClick, strong }: { icon: LucideIcon; label: string; onClick: () => void; strong?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cx('flex h-[52px] min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-[20px] text-[11px] transition-colors active:bg-white/10', strong ? 'bg-white/15 text-primary' : 'text-secondary')}>
      <Icon size={20} strokeWidth={1.75} aria-hidden />
      {label}
    </button>
  );
}
