import { Eye, EyeOff, Film, Lock, LockOpen, Music, Type, Volume2, VolumeX, Zap } from 'lucide-react';
import { useState } from 'react';
import { cx } from '../../lib/utils';
import { useEditor } from '../../store/editor';
import { trackColors } from '../../theme/tokens';
import type { Track as TrackData } from '../../types';
import { MEDIA_DRAG } from '../sidebar/MediaTab';
import { IconButton } from '../ui/IconButton';
import { Clip } from './Clip';

interface Props {
  track: TrackData;
  height: number;
  /** Converts a pointer's clientX to seconds on the timeline. */
  headerWidth: number;
  timeAt: (clientX: number) => number;
}

const ICONS = { text: Type, video: Film, audio: Music, fx: Zap };

export function Track({ track, height, headerWidth, timeAt }: Props) {
  const clips = useEditor((s) => s.clips);
  const { toggleTrack, addMediaToTimeline } = useEditor.getState();
  const [over, setOver] = useState(false);
  const audible = track.id !== 'text';
  const Icon = ICONS[track.id];
  const name = track.name.toLowerCase();

  return (
    <div className="flex border-b border-line" role="group" aria-label={`${track.name} track`}>
      <div
        className="sticky left-0 z-30 flex shrink-0 items-center justify-between border-r border-line bg-[#131313] pl-2.5 pr-1"
        title={track.name}
        style={{ width: headerWidth }}
      >
        <Icon size={14} aria-hidden style={{ color: trackColors[track.id] }} />
        <span className="flex">
          {audible && (
            <IconButton size="sm" className="!size-[22px] [@media(pointer:coarse)]:!size-7" icon={track.muted ? VolumeX : Volume2} label={`${track.muted ? 'Unmute' : 'Mute'} ${name}`} active={track.muted} onClick={() => toggleTrack(track.id, 'muted')} />
          )}
          <IconButton size="sm" className="!size-[22px] [@media(pointer:coarse)]:!size-7" icon={track.locked ? Lock : LockOpen} label={`${track.locked ? 'Unlock' : 'Lock'} ${name}`} active={track.locked} onClick={() => toggleTrack(track.id, 'locked')} />
          <IconButton size="sm" className="!size-[22px] [@media(pointer:coarse)]:!size-7" icon={track.hidden ? EyeOff : Eye} label={`${track.hidden ? 'Show' : 'Hide'} ${name}`} active={track.hidden} onClick={() => toggleTrack(track.id, 'hidden')} />
        </span>
      </div>

      <div
        data-lane
        onDragOver={(e) => {
          if (!e.dataTransfer.types.includes(MEDIA_DRAG)) return;
          e.preventDefault();
          e.dataTransfer.dropEffect = 'copy';
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          setOver(false);
          const item = useEditor.getState().media.find((m) => m.id === e.dataTransfer.getData(MEDIA_DRAG));
          if (!item) return;
          e.preventDefault();
          addMediaToTimeline(item, Math.max(0, timeAt(e.clientX)));
        }}
        className={cx('flex-1 py-[3px] transition-colors', over && 'bg-white/5')}
      >
        <div className={cx('relative transition-opacity', (track.hidden || track.muted) && 'opacity-35')} style={{ height: height - 6 }}>
          {clips.map((c) => c.track === track.id && <Clip key={c.id} clip={c} height={height - 6} />)}
        </div>
      </div>
    </div>
  );
}
