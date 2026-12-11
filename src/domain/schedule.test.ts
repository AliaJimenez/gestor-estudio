import { describe, expect, it } from 'vitest';
import { PLAN } from '../data/plan';
import { plannedSchedule, scheduleEnd, studyMinutes } from './schedule';
import { formatClock } from './time';

const asText = (day: (typeof PLAN)[number]) =>
  plannedSchedule(day).map((t) => `${formatClock(t.start)}-${formatClock(t.end)}`);

describe('plannedSchedule', () => {
  it('lays out a normal day from 09:00 to 16:00', () => {
    const day1 = PLAN[0];
    expect(asText(day1)).toEqual(['09:00-11:00', '11:15-13:45', '14:30-15:30', '15:30-16:00']);
    expect(formatClock(scheduleEnd(plannedSchedule(day1)))).toBe('16:00');
  });

  it('handles the half day of Dec 16 (two blocks, 180 study minutes)', () => {
    const day4 = PLAN.find((d) => d.originalDate === '2026-12-16')!;
    expect(asText(day4)).toEqual(['09:00-10:30', '10:45-12:15']);
    expect(studyMinutes(day4)).toBe(180);
  });

  it('handles the final day with its own durations', () => {
    const last = PLAN.at(-1)!;
    expect(asText(last)).toEqual(['09:00-12:00', '13:00-15:00', '15:00-16:00']);
  });
});
