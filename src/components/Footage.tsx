import { useEffect, useRef } from 'react';
import { drawScene, type SceneId } from '../lib/scenes';
import { cx } from '../lib/utils';

interface Props {
  scene?: SceneId;
  videoUrl?: string;
  /** Source time in seconds. */
  time: number;
  width?: number;
  height?: number;
  playing?: boolean;
  rate?: number;
  volume?: number;
  className?: string;
}

/** One frame of footage: a drawn mock scene, or an uploaded video seeked to `time`. */
export function Footage({ scene, videoUrl, time, width = 180, height = 320, playing = false, rate = 1, volume = 0, className }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const video = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const c = canvas.current?.getContext('2d');
    if (c && scene) drawScene(c, scene, time, width, height);
  }, [scene, time, width, height]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.playbackRate = Math.min(16, Math.max(0.0625, rate));
    v.volume = volume;
    v.muted = volume === 0;
  }, [rate, volume, videoUrl]);

  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (playing && v.paused) v.play().catch(() => {});
    if (!playing && !v.paused) v.pause();
    if ((!playing || !v.seeking) && Math.abs(v.currentTime - time) > (playing ? 0.12 : 0.015)) v.currentTime = time;
  }, [time, playing, videoUrl]);

  // Give the decoder back as soon as the player goes; browsers only have a few.
  useEffect(() => {
    const v = video.current;
    // Put the file back if an earlier cleanup took it (React mounts twice in development).
    if (v && videoUrl && v.getAttribute('src') !== videoUrl) v.src = videoUrl;
    return () => {
      if (!v) return;
      v.pause();
      v.removeAttribute('src');
      v.load();
    };
  }, [videoUrl]);

  const cls = cx('block size-full object-cover', className);
  if (videoUrl) return <video ref={video} src={videoUrl} playsInline preload="auto" className={cls} />;
  return <canvas ref={canvas} width={width} height={height} className={cls} />;
}
