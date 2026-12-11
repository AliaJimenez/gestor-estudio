/*
 * What actually happened on a jornada. One DayLog per jornada (keyed by dayId).
 * All times are minutes since local midnight of the date the jornada was worked on.
 */

export type DayEvent =
  | { kind: 'blockDone'; blockId: string; at: number }
  | { kind: 'pause'; from: number; to?: number }
  | { kind: 'resourceChecked'; resourceId: string; at: number };

export interface DayLog {
  /** Real start time ("Empecé ahora" / "Empecé a las…"). Undefined = not started. */
  actualStart?: number;
  events: DayEvent[];
  /** "Comprimir pausas" switch. */
  compressBreaks: boolean;
  /** Set by the day closure (milestone 7). A day only counts as completed once closed. */
  closedAt?: string;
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
 * Any sign that the user worked on the jornada: a start time, a finished block or a
 * checked resource. Used to tell a "lost" day from a partially done one.
 */
export function hasActivity(log: DayLog | undefined): boolean {
  if (!log) return false;
  if (log.actualStart !== undefined) return true;
  return log.events.some((e) => e.kind === 'blockDone' || e.kind === 'resourceChecked');
}
