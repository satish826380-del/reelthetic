import { useRef } from 'react';
import { clipsBetween, end, totalDuration, transformAt } from '../lib/clips';
import type { StartFxId } from '../lib/startFx';
import type { AspectRatio, Clip, Track, Transform } from '../types';
import { captionsForFrame, hasDepth } from '../lib/captions';
import { CaptionLayer } from './CaptionText';
import { Footage } from './Footage';
import { StartFxLayer, showsStartFx } from './StartFxLayer';

export const FRAMES: Record<AspectRatio, { ratio: number; w: number; h: number; radius: number }> = {
  '9:16': { ratio: 9 / 16, w: 360, h: 640, radius: 34 },
  '1:1': { ratio: 1, w: 480, h: 480, radius: 26 },
  '16:9': { ratio: 16 / 9, w: 640, h: 360, radius: 22 },
};

const css = (t: Transform) => `translate(${t.x}%, ${t.y}%) rotate(${t.rotation}deg) scale(${t.scale})`;

/** How long before its cut an uploaded clip starts loading. */
const READY = 2;

/** What's on screen at `time`. Parked at the very end, that's the last frame rather than black. */
export function onScreen(clips: Clip[], tracks: Track[], time: number, w: number, h: number) {
  const now = Math.min(time, totalDuration(clips) - 1e-3);
  const live = (c: Clip) => now >= c.start && now < end(c);
  const nearby = clipsBetween(clips, now, now + READY);
  const shown = (id: string) => !tracks.find((t) => t.id === id)!.hidden;
  const video = shown('video') ? nearby.find((c) => c.track === 'video' && live(c)) : undefined;
  return {
    now,
    video,
    captions: shown('text') ? captionsForFrame(video, now, nearby.filter((c) => c.track === 'text' && live(c)), w, h) : [],
    upcoming: nearby.find((c) => c.track === 'video' && c.videoUrl && c.start > now && c.start - now < READY),
  };
}

interface Props {
  clips: Clip[];
  tracks: Track[];
  /** Seconds into the reel. */
  time: number;
  w: number;
  h: number;
  playing?: boolean;
  volume?: number;
  onPick?: () => void;
  /** Put hero words behind the person in the shot. */
  depth?: boolean;
  /** The effect the reel opens with. */
  startFx?: StartFxId | null;
}

/** The finished picture at one moment: footage, opening effect and captions. Fills its parent. */
export function ReelScreen({ clips, tracks, time, w, h, playing = false, volume = 0, onPick, depth = false, startFx = null }: Props) {
  const liveLayer = useRef<HTMLDivElement>(null);
  const { now, video, captions, upcoming } = onScreen(clips, tracks, time, w, h);
  const muted = tracks.find((t) => t.id === 'video')!.muted;

  const local = video ? now - video.start : 0;
  const layered = depth && !!video?.videoUrl && captions.some(hasDepth);
  const opening = !!video && showsStartFx(startFx, now, playing);
  // The next uploaded clip loads out of sight, so the cut to it doesn't flash. A shot from the
  // same file needs nothing: the player on screen carries on into it.
  const picture = (c: Clip) => c.motion?.url ?? c.videoUrl;
  const next = video && upcoming && picture(upcoming) !== picture(video) ? upcoming : undefined;

  // Keyed by file, so one <video> plays every shot cut from it, in order. A player per shot runs
  // the browser out of decoders and leaves the picture blank.
  const key = (c: Clip) => (c.videoUrl ? `file:${picture(c)}` : c.id);
  const layers = [video, next].filter((c): c is Clip => !!c);
  const find = () => liveLayer.current?.querySelector('video, canvas') ?? null;

  return (
    <div data-reel-screen className="absolute inset-0" onClick={onPick}>
      {layers.map((c) => {
        const live = c === video;
        const at = live ? local : 0;
        const t = transformAt(c, at);
        return (
          <div key={key(c)} ref={live ? liveLayer : undefined} className="absolute inset-0" style={c === next ? { visibility: 'hidden' } : undefined}>
            <div className="absolute inset-0" style={{ transform: css(t), opacity: t.opacity }}>
              <Footage
                scene={c.scene}
                videoUrl={picture(c)}
                time={c.inPoint + at * c.speed}
                width={w}
                height={h}
                playing={playing && live}
                rate={c.speed}
                volume={live && !muted ? volume * c.volume : 0}
              />
            </div>
          </div>
        );
      })}
      {opening && startFx && video && <StartFxLayer id={startFx} clip={video} local={local} now={now} w={w} h={h} find={find} />}
      {captions.length > 0 && <CaptionLayer
        clips={captions}
        now={now}
        w={w}
        h={h}
        playing={playing}
        footage={layered && video && !opening ? { clip: video, local, find } : undefined}
      />}
    </div>
  );
}
