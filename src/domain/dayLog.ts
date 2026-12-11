import type { IsoDate } from '../data/types';

/*
 * What actually happened on a jornada. One DayLog per jornada (keyed by dayId).
 * All times are minutes since local midnight of the date the jornada was worked on.
 */

export type DayEvent =
  | { kind: 'blockDone'; blockId: string; at: number }
  | { kind: 'pause'; from: number; to?: number }
  | { kind: 'resourceChecked'; resourceId: string; at: number }
  | {
      kind: 'focus';
      /** "<blockId>#<cycle>" */
      id: string;
      blockId: string;
      /** Real focus minutes (a skipped focus counts what was actually done). */
      minutes: number;
      at: number;
      goal?: string;
      outcome?: FocusOutcome;
    };

/** "¿Lo logré?" after each focus. */
export type FocusOutcome = 'si' | 'a-medias' | 'no';

export type FocusEvent = Extract<DayEvent, { kind: 'focus' }>;

export interface DayLog {
  /** Real start time ("Empecé ahora" / "Empecé a las…"). Undefined = not started. */
  actualStart?: number;
  events: DayEvent[];
  /** "Comprimir pausas" switch. */
  compressBreaks: boolean;
  /** Set by the day closure (milestone 7). A day only counts as completed once closed. */
  closedAt?: string;
  /** Local dates on which there was activity on this jornada (for the streak). */
  activeDates?: IsoDate[];
}

export const EMPTY_LOG: DayLog = { events: [], compressBreaks: false };

export function doneBlockIds(log: DayLog | undefined): Set<string> {
  const ids = new Set<string>();
  for (const e of log?.events ?? []) if (e.kind === 'blockDone') ids.add(e.blockId);
  return ids;
}

export function blockDoneAt(log: DayLog, blockId: string): number | undefined {
  for (const e of log.events) if (e.kind === 'blockDone' && e.blockId === blockId) return e.at;
  return undefined;
}

export function pauses(log: DayLog): { from: number; to?: number }[] {
  return log.events
    .filter((e): e is Extract<DayEvent, { kind: 'pause' }> => e.kind === 'pause')
    .map(({ from, to }) => ({ from, to }))
    .sort((a, b) => a.from - b.from);
}

export function openPause(log: DayLog | undefined): boolean {
  return (log?.events ?? []).some((e) => e.kind === 'pause' && e.to === undefined);
}

/**
 * Any sign that the user worked on the jornada: a start time, a finished block, a checked
 * resource or a Pomodoro focus. Used to tell a "lost" day from a partially done one.
 */
export function hasActivity(log: DayLog | undefined): boolean {
  if (!log) return false;
  if (log.actualStart !== undefined) return true;
  return log.events.some((e) => e.kind === 'blockDone' || e.kind === 'resourceChecked' || e.kind === 'focus');
}

export function checkedResourceIds(log: DayLog | undefined): Set<string> {
  const ids = new Set<string>();
  for (const e of log?.events ?? []) if (e.kind === 'resourceChecked') ids.add(e.resourceId);
  return ids;
}

export function focusEvents(log: DayLog | undefined): FocusEvent[] {
  return (log?.events ?? []).filter((e): e is FocusEvent => e.kind === 'focus');
}

/** Total real focus minutes recorded with the Pomodoro. */
export function focusMinutes(log: DayLog | undefined): number {
  return focusEvents(log).reduce((s, e) => s + e.minutes, 0);
}
