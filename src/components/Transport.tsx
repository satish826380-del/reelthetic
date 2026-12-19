import { Pause, Play, StepBack, StepForward } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { clockTime, onClock } from '../lib/clock';
import { cx, timecode } from '../lib/utils';
import { useDuration, useEditor } from '../store/editor';
import { IconButton } from './ui/IconButton';

/** `steps` adds the frame-by-frame buttons; `large` is the touch-sized version. */
export function PlayControls({ steps, large }: { steps?: boolean; large?: boolean }) {
  const playing = useEditor((s) => s.playing);
  const { togglePlay, step } = useEditor.getState();
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {steps && <IconButton icon={StepBack} label="Back one frame" shortcut="←" onClick={() => step(-1)} />}
      <button
        type="button"
        aria-label={playing ? 'Pause' : 'Play'}
        title={`${playing ? 'Pause' : 'Play'} (Space)`}
        onClick={togglePlay}
        className={cx(large ? 'size-11' : 'size-9', 'grid shrink-0 place-items-center rounded-full bg-primary text-bg transition-transform hover:scale-105 active:scale-95')}
      >
        {playing ? <Pause size={large ? 18 : 15} fill="currentColor" aria-hidden /> : <Play size={large ? 18 : 15} fill="currentColor" className="ml-0.5" aria-hidden />}
      </button>
      {steps && <IconButton icon={StepForward} label="Forward one frame" shortcut="→" onClick={() => step(1)} />}
    </div>
  );
}

export function Clock({ tight }: { tight?: boolean }) {
  const total = useDuration();
  const time = useRef<HTMLSpanElement>(null);
  // Written straight from the playback clock, frame by frame, without re-rendering.
  useEffect(() => {
    let shown = '';
    const show = (t: number) => {
      const text = timecode(t);
      if (text !== shown && time.current) time.current.textContent = shown = text;
    };
    show(clockTime());
    return onClock(show);
  }, []);
  return (
    <span className="tnum whitespace-nowrap text-ui">
      <span ref={time}>{timecode(clockTime())}</span> <span className={cx('hidden text-secondary', tight ? 'min-[900px]:inline' : 'md:inline')}>/ {timecode(total)}</span>
    </span>
  );
}
