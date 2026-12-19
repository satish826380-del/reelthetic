import { useEffect, useState } from 'react';

/** Seconds since `active` became true; holds `rest` while inactive. */
export function useLoopTime(active: boolean, rest = 0) {
  const [t, setT] = useState(rest);
  useEffect(() => {
    if (!active) return setT(rest);
    const start = performance.now();
    let raf = requestAnimationFrame(function tick(now) {
      setT(Math.max(0, now - start) / 1000);
      raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [active, rest]);
  return t;
}
