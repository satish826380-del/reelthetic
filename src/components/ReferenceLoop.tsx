import { useLoopTime } from '../hooks/useLoopTime';
import type { Reference } from '../types';
import { Footage } from './Footage';

/** Muted loop of a reference. Mock reels cut between scenes at their real pace. */
export function ReferenceLoop({ reference, playing, large }: { reference: Reference; playing: boolean; large?: boolean }) {
  const t = useLoopTime(playing);
  if (reference.videoUrl)
    return <Footage videoUrl={reference.videoUrl} time={playing ? t % reference.duration : Math.min(0.5, reference.duration / 2)} playing={playing} />;

  const shot = Math.floor((t * reference.pace) / 10);
  const inShot = t - (shot * 10) / reference.pace;
  const scene = reference.scenes[shot % reference.scenes.length];
  const punch = reference.style.transition === 'punch' && playing ? 1 + Math.max(0, 0.25 - inShot) * 0.7 : 1;
  return (
    <div className="size-full" style={{ transform: `scale(${punch})` }}>
      <Footage scene={scene} time={1 + t} width={large ? 360 : 180} height={large ? 640 : 320} />
    </div>
  );
}
