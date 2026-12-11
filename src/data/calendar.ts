import type { IsoDate } from './types';

/** America/Santo_Domingo is UTC-4 all year (no daylight saving time). */
export const TIMEZONE_OFFSET_MIN = -4 * 60;

/** Days off: no study at all, even if they are weekdays. */
export const FREE_DATES: readonly IsoDate[] = [
  '2026-12-24',
  '2026-12-25',
  '2026-12-31',
  '2027-01-01',
  '2027-01-02',
];

/** Weekend dates that are study days anyway. */
export const WEEKEND_STUDY_DATES: readonly IsoDate[] = ['2027-01-03'];

/** Normal daily study capacity, in minutes (120 + 150 + 60 + 30). */
export const FULL_DAY_CAPACITY_MIN = 360;

/** Dates with reduced capacity (study minutes, breaks not counted). */
export const REDUCED_CAPACITY: Readonly<Record<IsoDate, number>> = {
  '2026-12-16': 180, // birthday: half day
};

/** First day of the plan (moved from Fri Dec 11 to Mon Dec 14). Calendar views start on this week. */
export const PLAN_START_DATE: IsoDate = '2026-12-14';

/** Default "last possible study day". The interview date is announced from Jan 5. */
export const DEFAULT_DEADLINE: IsoDate = '2027-01-06';
