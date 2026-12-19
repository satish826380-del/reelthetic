import { Plus, Upload } from 'lucide-react';
import { memo } from 'react';
import { peak, shortTime } from '../../lib/utils';
import { useEditor } from '../../store/editor';
import type { MediaItem } from '../../types';
import { importFiles } from '../../lib/importFiles';
import { Dropzone } from '../ui/Dropzone';
import { MEDIA_DRAG } from './MediaTab';

export function AudioTab() {
  const media = useEditor((s) => s.media);
  return (
    <>
      <Dropzone accept="audio/*,.mp3,.wav,.m4a" onFiles={(f) => void importFiles(f)}>
        {(browse) => (
          <button type="button" onClick={browse} className="flex w-full items-center justify-center gap-2 rounded-card py-4 text-ui font-medium transition-colors hover:bg-raised">
            <Upload size={15} aria-hidden /> Import music or a voiceover
          </button>
        )}
      </Dropzone>
      <List title="Music" items={media.filter((m) => m.kind === 'audio')} />
      <List title="Sound effects" items={media.filter((m) => m.kind === 'fx')} />
    </>
  );
}

function List({ title, items }: { title: string; items: MediaItem[] }) {
  return (
    <section className="space-y-2">
      <h3 className="text-ui font-medium">{title}</h3>
      <ul className="space-y-1.5">
        {items.map((m) => (
          <AudioRow key={m.id} item={m} />
        ))}
      </ul>
    </section>
  );
}

const AudioRow = memo(function AudioRow({ item }: { item: MediaItem }) {
  const add = useEditor((s) => s.addMediaToTimeline);
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(MEDIA_DRAG, item.id);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      className="flex cursor-grab items-center gap-3 rounded-card border border-line bg-raised py-2 pl-3 pr-2 shadow-inset transition-colors hover:bg-hover"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-ui">{item.name}</span>
        <span className="tnum block text-2xs text-secondary">{item.duration < 10 ? `${item.duration.toFixed(1)}s` : shortTime(item.duration)}</span>
      </span>
      <svg viewBox="0 0 84 24" className="h-6 w-[84px] text-muted" aria-hidden>
        {Array.from({ length: 28 }, (_, i) => {
          const h = peak(item.name, i) * 22;
          return <rect key={i} x={i * 3} y={12 - h / 2} width={1.5} height={h} rx={0.75} fill="currentColor" />;
        })}
      </svg>
      <button type="button" aria-label={`Add ${item.name} to timeline`} title="Add at playhead" onClick={() => add(item)} className="grid size-7 place-items-center rounded-button text-secondary transition-colors hover:bg-primary hover:text-bg">
        <Plus size={14} aria-hidden />
      </button>
    </li>
  );
});
