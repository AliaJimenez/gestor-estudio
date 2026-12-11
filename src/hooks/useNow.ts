import { useEffect, useState } from 'react';

/**
 * Current instant, refreshed every `intervalMs`. Screens always derive times from this
 * real clock (never by adding up ticks), so nothing drifts when the tab sleeps.
 */
export function useNow(intervalMs = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, intervalMs);
    // Coming back from the background: refresh right away.
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [intervalMs]);
  return now;
}
