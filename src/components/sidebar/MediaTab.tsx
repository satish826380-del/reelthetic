import { GripVertical, Plus, Trash2, Upload } from 'lucide-react';
import { useState } from 'react';
import { useLoopTime } from '../../hooks/useLoopTime';
import { importFiles } from '../../lib/importFiles';
import { ACCEPT } from '../../lib/upload';
import { shortTime } from '../../lib/utils';
import { useEditor } from '../../store/editor';
import type { MediaItem } from '../../types';
import { Footage } from '../Footage';
import { Dropzone } from '../ui/Dropzone';

export const MEDIA_DRAG = 'application/x-reelthetic-media';

export function MediaTab() {
  const media = useEditor((s) => s.media);
  const clips = media.filter((m) => m.kind === 'video');

  return (
    <>
      <Dropzone accept={ACCEPT} onFiles={(f) => void importFiles(f)}>
        {(browse) => (
          <button type="button" onClick={browse} className="flex w-full flex-col items-center gap-1 rounded-card py-5 text-ui font-medium transition-colors hover:bg-raised">
            <Upload size={18} aria-hidden className="mb-1" /> Import video or audio
            <span className="font-normal text-secondary">Browse, or drop files here</span>
          </button>
        )}
      </Dropzone>
      <div className="grid grid-cols-2 gap-3">
        {clips.map((m) => (
          <MediaCard key={m.id} item={m} />
        ))}
      </div>
    </>
  );
}

function MediaCard({ item }: { item: MediaItem }) {
  const [hover, setHover] = useState(false);
  const time = useLoopTime(hover, 1);
  const add = useEditor((s) => s.addMediaToTimeline);
  const used = useEditor((s) => s.clips.some((c) => (item.videoUrl ? c.videoUrl === item.videoUrl : c.track === 'video' && c.scene === item.scene)));
  const [asking, setAsking] = useState(false);

  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(MEDIA_DRAG, item.id);
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onPointerEnter={(e) => setHover(e.pointerType === 'mouse' && !e.buttons)}
      onPointerLeave={() => setHover(false)}
      className="group cursor-grab transition-transform hover:scale-[1.02] active:cursor-grabbing"
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-card border border-line bg-bg">
        {/* A still until hovered: a live player per card would use up the browser's video decoders. */}
        {item.videoUrl && !hover ? (
          item.poster && <img src={item.poster} alt="" className="block size-full object-cover" />
        ) : (
          <Footage scene={item.scene} videoUrl={item.videoUrl} time={item.videoUrl ? time % item.duration : time} width={160} height={200} playing={hover} />
        )}
        <GripVertical size={16} aria-hidden className="absolute left-1.5 top-2 text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.9)]" />
        <span className="tnum absolute bottom-2 left-2 rounded-md bg-black/75 px-1.5 text-2xs">{shortTime(item.duration)}</span>
        <button
          type="button"
          aria-label={`Delete ${item.name}`}
          title="Delete"
          onClick={() => setAsking(true)}
          className="absolute right-1.5 top-1.5 grid size-7 place-items-center rounded-full bg-black/60 text-white opacity-0 backdrop-blur transition-opacity hover:bg-black/80 [@media(hover:none)]:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"
        >
          <Trash2 size={13} aria-hidden />
        </button>
        {asking && (
          <div role="alertdialog" aria-label={`Delete ${item.name}?`} className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/80 p-3 text-center backdrop-blur-sm">
            <p className="text-ui font-medium">Delete this video?</p>
            <p className="text-2xs text-secondary">{used ? 'Its shots come off the timeline too.' : 'It’s removed from this browser.'}</p>
            <div className="flex w-full gap-1.5">
              <button type="button" autoFocus className="btn-outline h-8 flex-1 text-2xs" onClick={() => setAsking(false)}>
                Cancel
              </button>
              <button type="button" className="btn-primary h-8 flex-1 text-2xs" onClick={() => useEditor.getState().removeMedia(item.id)}>
                Delete
              </button>
            </div>
          </div>
        )}
        <button
          type="button"
          aria-label={`Add ${item.name} to timeline`}
          title="Add at playhead"
          onClick={() => add(item)}
          className="absolute bottom-2 right-2 grid size-6 place-items-center rounded-button bg-primary text-bg opacity-0 transition-opacity [@media(hover:none)]:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"
        >
          <Plus size={14} aria-hidden />
        </button>
      </div>
      <p className="mt-1.5 truncate text-ui text-secondary">{item.name}</p>
    </div>
  );
}
