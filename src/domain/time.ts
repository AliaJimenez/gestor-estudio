import { TIMEZONE_OFFSET_MIN } from '../data/calendar';
import type { ClockTime, IsoDate } from '../data/types';

/*
 * Small date/time helpers.
 *
 * Conventions used across the app:
 *   - A calendar date is an ISO string "YYYY-MM-DD" (IsoDate).
 *   - A time of day is a number of minutes since local midnight (0..1439+).
 *     Values above 1440 are allowed: they mean "after midnight" (e.g. a day that ends late).
 *   - "Local" always means America/Santo_Domingo (fixed UTC-4), regardless of the
 *     device time zone. That keeps the app correct even if the phone is misconfigured.
 */

const MS_PER_MIN = 60_000;
const MIN_PER_DAY = 24 * 60;

/** "09:30" -> 570. Throws on invalid input so bugs surface early. */
export function parseClock(time: ClockTime): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time.trim());
  if (!match) throw new Error(`Invalid time: "${time}"`);
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) throw new Error(`Invalid time: "${time}"`);
  return hours * 60 + minutes;
}

/** 570 -> "09:30". Minutes past midnight wrap around (1500 -> "01:00"). */
export function formatClock(minutes: number): ClockTime {
  const normalized = ((Math.round(minutes) % MIN_PER_DAY) + MIN_PER_DAY) % MIN_PER_DAY;
  const h = Math.floor(normalized / 60);
  const m = normalized % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Shifts a real instant into "local wall clock" expressed as a UTC Date. */
function toLocalWallClock(now: Date): Date {
  return new Date(now.getTime() + TIMEZONE_OFFSET_MIN * MS_PER_MIN);
}

/** Local calendar date of an instant. */
export function localDate(now: Date): IsoDate {
  return toLocalWallClock(now).toISOString().slice(0, 10);
}

/** Local minutes since midnight of an instant (with seconds as a fraction). */
export function localMinutes(now: Date): number {
  const wall = toLocalWallClock(now);
  return wall.getUTCHours() * 60 + wall.getUTCMinutes() + wall.getUTCSeconds() / 60;
}

/** Real instant for a local date + minutes since midnight. Inverse of localDate/localMinutes. */
export function toInstant(date: IsoDate, minutes: number): Date {
  const midnightUtc = Date.parse(`${date}T00:00:00Z`);
  return new Date(midnightUtc + (minutes - TIMEZONE_OFFSET_MIN) * MS_PER_MIN);
}

/** Adds (or subtracts) whole days to an ISO date. */
export function addDays(date: IsoDate, days: number): IsoDate {
  const ms = Date.parse(`${date}T00:00:00Z`) + days * MIN_PER_DAY * MS_PER_MIN;
  return new Date(ms).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: IsoDate, b: IsoDate): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / (MIN_PER_DAY * MS_PER_MIN));
}

/** 0 = Sunday ... 6 = Saturday. */
export function dayOfWeek(date: IsoDate): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Monday of the week that contains `date`. */
export function startOfWeek(date: IsoDate): IsoDate {
  const offset = (dayOfWeek(date) + 6) % 7; // Monday -> 0, Sunday -> 6
  return addDays(date, -offset);
}

const WEEKDAYS_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const WEEKDAYS_LONG = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS_SHORT = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MONTHS_LONG = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

/** "2026-12-11" -> "vie 11 dic" */
export function formatDateShort(date: IsoDate): string {
  const [, month, day] = date.split('-').map(Number);
  return `${WEEKDAYS_SHORT[dayOfWeek(date)]} ${day} ${MONTHS_SHORT[month - 1]}`;
}

/** "2026-12-11" -> "viernes 11 de diciembre" */
export function formatDateLong(date: IsoDate): string {
  const [, month, day] = date.split('-').map(Number);
  return `${WEEKDAYS_LONG[dayOfWeek(date)]} ${day} de ${MONTHS_LONG[month - 1]}`;
}

/** 135 -> "2 h 15 min", 45 -> "45 min", 120 -> "2 h" */
export function formatDuration(minutes: number): string {
  const total = Math.round(minutes);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${m} min`;
}

/** Countdown text from fractional minutes: 83.75 -> "1:23:45", 5.5 -> "5:30". Negative -> "0:00". */
export function formatCountdown(minutes: number): string {
  const totalSeconds = Math.max(0, Math.round(minutes * 60));
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** "lunes 14 de diciembre" -> "Lunes 14 de diciembre" (only the first letter). */
export function capitalizeFirst(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
