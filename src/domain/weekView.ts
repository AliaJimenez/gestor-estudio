import { DEFAULT_DEADLINE, PLAN_START_DATE } from '../data/calendar';
import type { IsoDate } from '../data/types';
import { DEFAULT_RULES, dateKind, type CalendarRules, type DateKind } from './calendar';
import { addDays, startOfWeek } from './time';

export interface WeekColumn {
  date: IsoDate;
  kind: DateKind;
  /** Jornada currently assigned to this date, if any. */
  dayId?: string;
}

/**
 * Columns of the weekly table. Monday to Friday always appear; Saturday and Sunday
 * only when they are study days or hold a jornada (e.g. Sunday Jan 3).
 */
export function weekColumns(
  weekStart: IsoDate,
  currentDates: Record<string, IsoDate>,
  rules: CalendarRules = DEFAULT_RULES,
): WeekColumn[] {
  const byDate = new Map(Object.entries(currentDates).map(([dayId, date]) => [date, dayId]));
  const columns: WeekColumn[] = [];
  for (let i = 0; i < 7; i++) {
    const date = addDays(weekStart, i);
    const kind = dateKind(date, rules);
    const dayId = byDate.get(date);
    const isWeekend = i >= 5;
    if (isWeekend && kind === 'fin-de-semana' && !dayId) continue;
    columns.push({ date, kind, dayId });
  }
  return columns;
}

/** Mondays of every week from the plan start to the later of the deadline and the last jornada. */
export function planWeeks(currentDates: Record<string, IsoDate>, deadline: IsoDate = DEFAULT_DEADLINE): IsoDate[] {
  const lastDate = [deadline, ...Object.values(currentDates)].sort().at(-1)!;
  const weeks: IsoDate[] = [];
  for (let monday = startOfWeek(PLAN_START_DATE); monday <= lastDate; monday = addDays(monday, 7)) {
    weeks.push(monday);
  }
  return weeks;
}
