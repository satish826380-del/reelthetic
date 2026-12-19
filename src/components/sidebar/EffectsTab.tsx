import { Ban } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useLoopTime } from '../../hooks/useLoopTime';
import { drawScene } from '../../lib/scenes';
import { START_FX, drawStartFx, type StartFxId } from '../../lib/startFx';
import { cx } from '../../lib/utils';
import { useEditor } from '../../store/editor';

/** The effect the reel opens with: one at a time, played at the very start, with its sound. */
export function EffectsTab() {
  const current = useEditor((s) => s.startFx);
  const empty = useEditor((s) => !s.clips.some((c) => c.track === 'video'));
  const { setStartFx } = useEditor.getState();
  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-ui font-medium">Opening effect</h3>
        <p className="text-ui text-secondary">{empty ? 'Add a video first.' : 'Plays as your reel starts, with its sound. Hover to preview.'}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <button
          type="button"
          aria-pressed={current === null}
          disabled={empty}
          onClick={() => setStartFx(null)}
          className="text-left transition-transform hover:scale-[1.02] focus-visible:rounded-card disabled:opacity-40"
        >
          <span className={cx('grid aspect-[3/4] place-items-center rounded-card border bg-black text-secondary', current === null ? 'border-primary' : 'border-line')}>
            <Ban size={18} aria-hidden />
          </span>
          <span className={cx('mt-1 block truncate text-2xs', current === null ? 'text-primary' : 'text-secondary')}>None</span>
        </button>
        {START_FX.map((f) => (
          <EffectCard key={f.id} id={f.id} name={f.name} look={f.look} active={current === f.id} disabled={empty} onApply={() => setStartFx(f.id)} />
        ))}
      </div>
    </section>
  );
}

const W = 120;
const H = 160;
const PAUSE = 0.5;

/** A sample shot with the effect over it; hovering plays it on a loop. */
function EffectCard({ id, name, look, active, disabled, onApply }: { id: StartFxId; name: string; look: string; active: boolean; disabled: boolean; onApply: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLCanvasElement | null>(null);
  const [hover, setHover] = useState(false);
  const t = useLoopTime(hover);
  const dur = START_FX.find((f) => f.id === id)!.dur;

  useEffect(() => {
    const c = ref.current!.getContext('2d')!;
    frame.current ??= Object.assign(document.createElement('canvas'), { width: W, height: H });
    // Slowed down by half, so it can be seen; then a moment on the finished shot.
    const at = hover ? (t % (dur * 2 + PAUSE)) / 2 : dur * 0.4;
    drawScene(frame.current.getContext('2d')!, 'driver', 2 + (hover ? t : 0), W, H);
    if (!drawStartFx(c, id, frame.current, at, W, H)) c.drawImage(frame.current, 0, 0);
  }, [id, hover, t, dur]);

  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      title={look}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onClick={onApply}
      className="text-left transition-transform hover:scale-[1.02] focus-visible:rounded-card disabled:opacity-40"
    >
      <span className={cx('block overflow-hidden rounded-card border bg-black', active ? 'border-primary' : 'border-line')}>
        <canvas ref={ref} width={W} height={H} aria-hidden className="block aspect-[3/4] w-full" />
      </span>
      <span className={cx('mt-1 block truncate text-2xs', active ? 'text-primary' : 'text-secondary')}>{name}</span>
    </button>
  );
}
