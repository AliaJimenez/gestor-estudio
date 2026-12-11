import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayOfWeek,
  daysBetween,
  formatClock,
  formatDateShort,
  formatDuration,
  localDate,
  localMinutes,
  parseClock,
  startOfWeek,
  toInstant,
} from './time';

describe('parseClock / formatClock', () => {
  it('round-trips HH:MM', () => {
    expect(parseClock('09:00')).toBe(540);
    expect(parseClock('9:05')).toBe(545);
    expect(formatClock(540)).toBe('09:00');
    expect(formatClock(1020)).toBe('17:00');
  });

  it('wraps times past midnight', () => {
    expect(formatClock(24 * 60 + 30)).toBe('00:30');
  });

  it('rejects invalid input', () => {
    expect(() => parseClock('25:00')).toThrow();
    expect(() => parseClock('9am')).toThrow();
  });
});

describe('local time in America/Santo_Domingo (UTC-4)', () => {
  it('uses the local date, not the UTC date', () => {
    // 02:30 UTC on Dec 12 is still 22:30 on Dec 11 in Santo Domingo.
    const instant = new Date('2026-12-12T02:30:00Z');
    expect(localDate(instant)).toBe('2026-12-11');
    expect(localMinutes(instant)).toBe(22 * 60 + 30);
  });

  it('toInstant is the inverse of localDate + localMinutes', () => {
    const instant = toInstant('2026-12-11', 600);
    expect(instant.toISOString()).toBe('2026-12-11T14:00:00.000Z');
    expect(localDate(instant)).toBe('2026-12-11');
    expect(localMinutes(instant)).toBe(600);
  });
});

describe('calendar arithmetic', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31');
    expect(daysBetween('2026-12-11', '2026-12-14')).toBe(3);
  });

  it('knows weekdays and week starts', () => {
    expect(dayOfWeek('2026-12-11')).toBe(5); // Friday
    expect(dayOfWeek('2027-01-03')).toBe(0); // Sunday
    expect(startOfWeek('2026-12-11')).toBe('2026-12-07');
    expect(startOfWeek('2027-01-03')).toBe('2026-12-28');
  });

  it('formats in Spanish', () => {
    expect(formatDateShort('2026-12-11')).toBe('vie 11 dic');
    expect(formatDuration(135)).toBe('2 h 15 min');
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(120)).toBe('2 h');
  });
});
