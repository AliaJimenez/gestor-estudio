import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { PLAN } from '../data/plan';
import type { IsoDate } from '../data/types';

/*
 * Where each jornada currently sits on the calendar.
 * The original date lives in the plan data and never changes; this store only keeps
 * the current date. Milestone 2 adds automatic rescheduling and the change history.
 */

export interface CalendarState {
  /** dayId -> current date */
  currentDates: Record<string, IsoDate>;
}

export function initialCurrentDates(): Record<string, IsoDate> {
  return Object.fromEntries(PLAN.map((d) => [d.id, d.originalDate]));
}

export const useCalendarStore = create<CalendarState>()(
  persist(
    () => ({
      currentDates: initialCurrentDates(),
    }),
    { name: 'gestor-estudio:calendar', version: 1 },
  ),
);

/** dayId assigned to a date, if any. */
export function dayIdOnDate(currentDates: Record<string, IsoDate>, date: IsoDate): string | undefined {
  return Object.keys(currentDates).find((id) => currentDates[id] === date);
}
