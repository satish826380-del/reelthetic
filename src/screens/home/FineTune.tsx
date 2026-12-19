import { useReducedMotion } from 'framer-motion';
import { Music, Pause, Play, Sparkles, Type, Video, type LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import { Footage } from '../../components/Footage';
import { ReelScreen } from '../../components/ReelScreen';
import { clips, PROJECT_NAME, tracks } from '../../data/mock';
import { plain } from '../../lib/captions';
import { totalDuration } from '../../lib/clips';
import { cx, timecode } from '../../lib/utils';
import { trackColors } from '../../theme/tokens';
import type { TrackType } from '../../types';
import { useClock, useInView } from './useClock';

const LENGTH = totalDuration(clips);
const ICONS: Record<TrackType, LucideIcon> = { text: Type, video: Video, audio: Music, fx: Sparkles };
const WAVE = Array.from({ length: 90 }, (_, i) => 25 + Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.31)) * 60);

/** A working slice of the editor: the sample project's four tracks under a playhead you can drag. */
export function FineTune() {
  const root = useRef<HTMLElement>(null);
  const inView = useInView(root, 0.35);
  const still = useReducedMotion();
  const [paused, setPaused] = useState(false);
  const playing = inView && !paused && !still;
  const [time, setTime] = useClock(playing, LENGTH, 7);
  const at = (time / LENGTH) * 100;

  return (
    <section ref={root} id="fine-tune" aria-labelledby="fine-title" className="scroll-mt-12 mx-auto max-w-[1440px] px-3 pt-24 md:px-6 md:pt-32">
      <div>
        <h2 id="fine-title" className="serif-title text-[clamp(34px,3.6vw,48px)] leading-[1.05] text-center mx-auto max-w-[22ch]">
          Or take the timeline yourself
        </h2>
        <p className="mx-auto mt-3 max-w-[56ch] text-center text-[15px] leading-[1.55] text-white/60">
          Fine-tune lays out every shot, caption, song and sound effect. Split, trim, drag and undo. On phones it’s called Edit. Drag the blue playhead below to scrub the sample project.
        </p>
      </div>

      <div className="mt-12 overflow-hidden rounded-[24px] bg-[#0D0D0D] p-2 text-primary shadow-[inset_0_2px_8px_rgba(255,255,255,.08),inset_0_1px_0_rgba(255,255,255,.18),0_50px_100px_-50px_rgba(0,0,0,.9)] md:rounded-[30px] md:p-3">
        <div className="flex items-center justify-between gap-3 px-3 py-2.5 md:px-4">
          <span className="truncate text-[14px] text-secondary">{PROJECT_NAME}</span>
          <span className="tnum shrink-0 text-[13px] text-secondary">
            {timecode(time)} <span className="text-muted">/ {timecode(LENGTH)}</span>
          </span>
        </div>
        <div className="grid gap-2 md:grid-cols-[minmax(0,240px)_1fr] md:gap-3">
          <div className="glass grid place-items-center rounded-[18px] p-3 md:p-4">
            <div className="relative aspect-[9/16] w-[min(200px,44vw)] overflow-hidden rounded-[16px] bg-black [container-type:size]">
              <ReelScreen clips={clips} tracks={tracks} time={time} w={360} h={640} />
            </div>
            <button
              type="button"
              onClick={() => setPaused(!paused)}
              aria-label={paused || still ? 'Play the sample project' : 'Pause the sample project'}
              className="btn-outline mt-3 h-9"
            >
              {paused || still ? <Play size={14} aria-hidden /> : <Pause size={14} aria-hidden />}
              {paused || still ? 'Play' : 'Pause'}
            </button>
          </div>

          <div className="glass flex flex-col justify-center overflow-x-auto rounded-[18px] p-2 md:p-3">
            <div className="relative min-w-[560px] pb-7">
              <div className="grid grid-cols-[96px_1fr] gap-2">
                {tracks.map((track) => {
                  const Icon = ICONS[track.id];
                  return (
                    <div key={track.id} className="contents">
                      <div className={cx('flex items-center gap-2 rounded-[10px] bg-raised px-2.5 text-[13px] text-secondary', track.id === 'video' ? 'h-[76px]' : 'h-10')}>
                        <Icon size={14} aria-hidden style={{ color: trackColors[track.id] }} />
                        {track.name}
                      </div>
                      <div className={cx('relative', track.id === 'video' ? 'h-[76px]' : 'h-10')}>
                        {clips
                          .filter((c) => c.track === track.id)
                          .map((c) => {
                            const color = trackColors[c.track];
                            return (
                              <div
                                key={c.id}
                                style={{ left: `${(c.start / LENGTH) * 100}%`, width: `calc(${(c.duration / LENGTH) * 100}% - 3px)`, background: `linear-gradient(${color}2E, ${color}2E), #181614`, borderColor: `${color}B0` }}
                                className="absolute inset-y-0 overflow-hidden rounded-[9px] border"
                              >
                                {c.scene && (
                                  <span className="absolute inset-0 opacity-55 mix-blend-luminosity">
                                    <Footage scene={c.scene} time={c.inPoint + 1} width={200} height={90} />
                                  </span>
                                )}
                                {c.track === 'audio' && (
                                  <span className="absolute inset-x-2 inset-y-1 flex items-center gap-[2px]">
                                    {WAVE.map((h, i) => (
                                      <span key={i} className="flex-1 rounded-full" style={{ height: `${h}%`, background: color }} />
                                    ))}
                                  </span>
                                )}
                                <span className="relative block truncate px-2 pt-1 text-[12px] font-medium">{c.track === 'text' ? plain(c.text ?? '') : c.name}</span>
                              </div>
                            );
                          })}
                      </div>
                    </div>
                  );
                })}
              </div>
              {/* The playhead spans every track; the range under it does the dragging, with keys too. */}
              <div className="absolute bottom-0 left-[104px] right-0 top-0">
                <span aria-hidden className="pointer-events-none absolute bottom-0 top-0 z-10 w-[2px] -translate-x-1/2 rounded-full bg-accent" style={{ left: `${at}%` }}>
                  <span className="absolute -left-[6px] bottom-0 size-3.5 rounded-full border-2 border-bg bg-accent" />
                </span>
                <input
                  type="range"
                  aria-label="Playhead"
                  aria-valuetext={timecode(time)}
                  min={0}
                  max={LENGTH}
                  step={0.01}
                  value={time}
                  onChange={(e) => {
                    setPaused(true);
                    setTime(Number(e.target.value));
                  }}
                  className="absolute inset-0 z-20 h-full w-full cursor-ew-resize appearance-none bg-transparent opacity-0"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
