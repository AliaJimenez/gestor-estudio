import { FREE_DATES, FULL_DAY_CAPACITY_MIN, REDUCED_CAPACITY, WEEKEND_STUDY_DATES } from '../data/calendar';
import type { IsoDate } from '../data/types';
import { dayOfWeek } from './time';

/** Calendar rules that the user can change in Settings. */
export interface CalendarRules {
  /** Saturdays the user opted in as extra study days. */
  extraSaturdays: boolean;
}

export const DEFAULT_RULES: CalendarRules = { extraSaturdays: false };

export type DateKind = 'estudio' | 'media-jornada' | 'libre' | 'fin-de-semana';

/** Classifies a date according to the fixed calendar and the user's rules. */
export function dateKind(date: IsoDate, rules: CalendarRules = DEFAULT_RULES): DateKind {
  if (FREE_DATES.includes(date)) return 'libre';
  if (WEEKEND_STUDY_DATES.includes(date)) return 'estudio';
  const weekday = dayOfWeek(date);
  if (weekday === 0) return 'fin-de-semana';
  if (weekday === 6) return rules.extraSaturdays ? 'estudio' : 'fin-de-semana';
  if (date in REDUCED_CAPACITY) return 'media-jornada';
  return 'estudio';
}

export function isStudyDate(date: IsoDate, rules: CalendarRules = DEFAULT_RULES): boolean {
  const kind = dateKind(date, rules);
  return kind === 'estudio' || kind === 'media-jornada';
}

/** Study minutes available on a date (0 on days off). */
export function capacityOf(date: IsoDate, rules: CalendarRules = DEFAULT_RULES): number {
  if (!isStudyDate(date, rules)) return 0;
  return REDUCED_CAPACITY[date] ?? FULL_DAY_CAPACITY_MIN;
}
