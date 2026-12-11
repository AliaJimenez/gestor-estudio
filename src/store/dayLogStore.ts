import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { EMPTY_LOG, type DayLog, type FocusEvent, type FocusOutcome } from '../domain/dayLog';
import { localDate } from '../domain/time';

/** Adds today's date to the log's active dates (used by the streak). */
function markActive(log: DayLog): DayLog {
  const today = localDate(new Date());
  const dates = log.activeDates ?? [];
  return dates.includes(today) ? log : { ...log, activeDates: [...dates, today] };
}

/*
 * What happened on each jornada (start time, finished blocks, pauses).
 * Times are minutes since local midnight; the screens pass localMinutes(new Date()).
 */

interface DayLogState {
  logs: Record<string, DayLog>;
  setStart: (dayId: string, minutes: number) => void;
  finishBlock: (dayId: string, blockId: string, at: number) => void;
  unfinishBlock: (dayId: string, blockId: string) => void;
  pause: (dayId: string, at: number) => void;
  resume: (dayId: string, at: number) => void;
  setCompressBreaks: (dayId: string, on: boolean) => void;
  recordFocus: (dayId: string, focus: Omit<FocusEvent, 'kind'>) => void;
  setFocusOutcome: (dayId: string, focusId: string, outcome: FocusOutcome) => void;
  toggleResource: (dayId: string, resourceId: string, at: number) => void;
  /** Marks the jornada as completed (only the day closure calls this). */
  closeDay: (dayId: string, closedAt: string) => void;
}

export const useDayLogStore = create<DayLogState>()(
  persist(
    (set) => {
      /** Applies `fn` to one log, creating it if needed. */
      const update = (dayId: string, fn: (log: DayLog) => DayLog) =>
        set((s) => ({ logs: { ...s.logs, [dayId]: fn(s.logs[dayId] ?? EMPTY_LOG) } }));

      return {
        logs: {},
        setStart: (dayId, minutes) => update(dayId, (log) => markActive({ ...log, actualStart: minutes })),
        finishBlock: (dayId, blockId, at) =>
          update(dayId, (log) => {
            // Finishing a block also ends a pause that is still open.
            const events = log.events.map((e) => (e.kind === 'pause' && e.to === undefined ? { ...e, to: at } : e));
            if (events.some((e) => e.kind === 'blockDone' && e.blockId === blockId)) return { ...log, events };
            return markActive({ ...log, events: [...events, { kind: 'blockDone', blockId, at }] });
          }),
        unfinishBlock: (dayId, blockId) =>
          update(dayId, (log) => ({
            ...log,
            events: log.events.filter((e) => !(e.kind === 'blockDone' && e.blockId === blockId)),
          })),
        pause: (dayId, at) =>
          update(dayId, (log) =>
            log.events.some((e) => e.kind === 'pause' && e.to === undefined)
              ? log
              : { ...log, events: [...log.events, { kind: 'pause', from: at }] },
          ),
        resume: (dayId, at) =>
          update(dayId, (log) => ({
            ...log,
            events: log.events.map((e) => (e.kind === 'pause' && e.to === undefined ? { ...e, to: at } : e)),
          })),
        setCompressBreaks: (dayId, on) => update(dayId, (log) => ({ ...log, compressBreaks: on })),
        recordFocus: (dayId, focus) =>
          update(dayId, (log) => markActive({
            ...log,
            // Re-recording the same cycle (e.g. after a restart) replaces the previous entry.
            events: [...log.events.filter((e) => !(e.kind === 'focus' && e.id === focus.id)), { kind: 'focus', ...focus }],
          })),
        closeDay: (dayId, closedAt) => update(dayId, (log) => ({ ...log, closedAt })),
        toggleResource: (dayId, resourceId, at) =>
          update(dayId, (log) => {
            const checked = log.events.some((e) => e.kind === 'resourceChecked' && e.resourceId === resourceId);
            if (checked) {
              return {
                ...log,
                events: log.events.filter((e) => !(e.kind === 'resourceChecked' && e.resourceId === resourceId)),
              };
            }
            return markActive({ ...log, events: [...log.events, { kind: 'resourceChecked', resourceId, at }] });
          }),
        setFocusOutcome: (dayId, focusId, outcome) =>
          update(dayId, (log) => ({
            ...log,
            events: log.events.map((e) => (e.kind === 'focus' && e.id === focusId ? { ...e, outcome } : e)),
          })),
      };
    },
    { name: 'gestor-estudio:day-logs', version: 1 },
  ),
);
