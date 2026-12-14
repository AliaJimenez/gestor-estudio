import type { RunEvent } from '../domain/pomodoro';
import { localMinutes } from '../domain/time';
import { useDayLogStore } from '../store/dayLogStore';
import { usePomodoroStore } from '../store/pomodoroStore';
import { useSettingsStore } from '../store/settingsStore';
import { useSyncConfig } from '../sync/syncConfig';
import { phaseAlert } from './alerts';

/**
 * Reacts to phase changes, wherever they come from (the clock or "Saltar"):
 * records real focus minutes on the jornada and alerts the user.
 */
export function handleRunEvents(events: RunEvent[], dayId: string, blockId: string): void {
  if (events.length === 0) return;
  const { soundOn, vibrationOn } = useSettingsStore.getState();
  // With sync push on, the server sends the system notification to every device: here only sound and vibration.
  const { key, pushEnabled } = useSyncConfig.getState();
  const options = { sound: soundOn, vibration: vibrationOn, notification: !(key && pushEnabled) };
  const recordFocus = useDayLogStore.getState().recordFocus;
  const finished = events.some((e) => e.type === 'finished');

  for (const event of events) {
    if (event.type === 'focusEnded' && event.minutes > 0) {
      recordFocus(dayId, {
        id: `${blockId}#${event.cycle}`,
        blockId,
        minutes: event.minutes,
        at: Math.floor(localMinutes(new Date(event.at))),
        goal: event.goal,
      });
    }
  }

  // One alert per batch is enough (several phases can end at once after the screen was locked).
  const last = events.at(-1)!;
  if (finished) {
    phaseAlert('Ciclos terminados', 'Completaste el Pomodoro de este bloque.', options);
  } else if (last.type === 'focusEnded') {
    if (!last.skipped) phaseAlert('Fin del enfoque', 'Toca descanso: levántate y aléjate de la pantalla.', options);
  } else if (last.type === 'breakEnded') {
    phaseAlert('Fin del descanso', 'Prepara el siguiente enfoque.', options);
  }
}

/** "Saltar" from the UI: same path as a phase ending on its own. */
export function skipCurrentPhase(): void {
  const run = usePomodoroStore.getState().run;
  if (!run) return;
  handleRunEvents(usePomodoroStore.getState().skip(), run.dayId, run.blockId);
}
