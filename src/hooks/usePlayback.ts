import { useEffect } from 'react';
import { setSoundVolume, startSound, stopSound } from '../lib/audio';
import { advanceClock, clockTime } from '../lib/clock';
import { totalDuration } from '../lib/clips';
import { useEditor } from '../store/editor';

/**
 * Advances the playback clock in real time while playing. The clock, not React state, carries the
 * per-frame time: the store's playhead follows it about 10 times a second (see lib/clock.ts).
 */
export function usePlayback() {
  const playing = useEditor((s) => s.playing);
  useEffect(() => {
    if (!playing) return;
    const start = () => {
      const s = useEditor.getState();
      void startSound(s.clips, s.tracks, s.volume, clockTime, s.startFx);
    };
    start();
    // Music follows edits and jumps made while playing.
    const unsubscribe = useEditor.subscribe((s, was) => {
      if (s.volume !== was.volume) setSoundVolume(s.volume);
      const jumped = s.playhead < was.playhead - 1e-3 || s.playhead > was.playhead + 0.3;
      if (s.playing && (jumped || s.clips !== was.clips || s.tracks !== was.tracks || s.startFx !== was.startFx)) start();
    });
    let last = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      const s = useEditor.getState();
      if (!s.playing) return;
      const total = totalDuration(s.clips);
      const next = clockTime() + Math.max(0, now - last) / 1000;
      last = now;
      if (next >= total) {
        advanceClock(total, now);
        return s.set({ playhead: total, playing: false });
      }
      advanceClock(next, now);
      raf = requestAnimationFrame(tick);
    });
    return () => {
      cancelAnimationFrame(raf);
      unsubscribe();
      stopSound();
    };
  }, [playing]);
}
