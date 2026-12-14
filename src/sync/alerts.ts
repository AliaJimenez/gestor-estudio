import type { IsoDate } from '../data/types';
import { addDays, toInstant } from '../domain/time';

/*
 * Notifications the server should send, computed from the current state.
 * Every device computes the same list from the same synced state, so it does not matter
 * which one sends it. Ids include the day and the XP, so progress replaces old reminders.
 */

export interface AlertEvent {
  id: string;
  /** Epoch ms. */
  at: number;
  title: string;
  body: string;
  tag: string;
}

export interface AlertInput {
  today: IsoDate;
  nowMs: number;
  /** XP earned today. */
  xpToday: number;
  goal: number;
  /** Title of today's unit, if today is a study day. */
  unitToday?: string;
  /** Title of tomorrow's unit, if tomorrow is a study day. */
  unitTomorrow?: string;
}

const MIN_AHEAD_MS = 20_000;
const MORNING_MIN = 9 * 60;
const EVENING_MIN = 19 * 60;
const LATE_MIN = 21 * 60 + 30;

/** Morning "today's unit" note, and evening reminders while the daily goal is not met. */
export function computeAlerts({ today, nowMs, xpToday, goal, unitToday, unitTomorrow }: AlertInput): AlertEvent[] {
  const events: AlertEvent[] = [];
  const left = goal - xpToday;
  if (unitToday && xpToday === 0) {
    events.push({ id: `morning-${today}`, at: toInstant(today, MORNING_MIN).getTime(), title: `Hoy toca: ${unitToday}`, body: 'Un episodio y un nivel son 5 minutos. Abre Jugar.', tag: 'juego' });
  }
  if (left > 0) {
    events.push({ id: `evening-${today}-${xpToday}`, at: toInstant(today, EVENING_MIN).getTime(), title: `Te faltan ${left} XP para tu meta`, body: xpToday ? 'Vas bien: un nivel más y la completas.' : 'Un nivel de 3 minutos mantiene tu racha.', tag: 'juego' });
    events.push({ id: `late-${today}-${xpToday}`, at: toInstant(today, LATE_MIN).getTime(), title: 'Última llamada de hoy', body: `${left} XP y la racha sigue viva.`, tag: 'juego' });
  }
  if (unitTomorrow) {
    const tomorrow = addDays(today, 1);
    events.push({ id: `morning-${tomorrow}`, at: toInstant(tomorrow, MORNING_MIN).getTime(), title: `Hoy toca: ${unitTomorrow}`, body: 'Un episodio y un nivel son 5 minutos. Abre Jugar.', tag: 'juego' });
  }
  return events.filter((e) => e.at > nowMs + MIN_AHEAD_MS);
}
