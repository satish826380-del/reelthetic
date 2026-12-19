import { useEffect, useRef, useState } from 'react';
import { clamp } from '../../lib/utils';

/** A looping clock in seconds that can be paused and scrubbed. */
export function useClock(playing: boolean, length: number, start = 0) {
  const [time, setTime] = useState(start);
  const len = useRef(length);
  len.current = length;
  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      // Capped, so coming back to a sleeping tab doesn't jump.
      const dt = clamp((now - last) / 1000, 0, 0.1);
      last = now;
      setTime((t) => (t + dt) % len.current);
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing]);
  return [time, setTime] as const;
}

/** True while the element is at least `amount` on screen. */
export function useInView<T extends Element>(ref: React.RefObject<T | null>, amount = 0.3) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: amount });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, [ref, amount]);
  return inView;
}
