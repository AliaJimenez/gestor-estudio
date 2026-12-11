import { useEffect } from 'react';
import { currentPhase } from '../domain/pomodoro';
import { handleRunEvents } from '../lib/pomodoroEvents';
import { usePomodoroStore } from '../store/pomodoroStore';
import { useWakeLock } from './useWakeLock';

/**
 * Mounted once at the app root: advances the active Pomodoro with the real clock
 * (so alerts fire on any screen) and keeps the screen on during focus.
 */
export function usePomodoroEngine(): void {
  const run = usePomodoroStore((s) => s.run);
  const running = run?.status === 'corriendo';

  useEffect(() => {
    if (!running) return;
    const check = () => {
      const current = usePomodoroStore.getState().run;
      if (!current) return;
      handleRunEvents(usePomodoroStore.getState().tick(), current.dayId, current.blockId);
    };
    check(); // catch up right away (e.g. after a reload)
    const id = window.setInterval(check, 1000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [running]);

  useWakeLock(running && run ? currentPhase(run)?.kind === 'enfoque' : false);
}
