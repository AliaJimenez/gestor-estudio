import { describe, expect, it } from 'vitest';
import { capacityOf, dateKind, isStudyDate } from './calendar';
import { planWeeks, weekColumns } from './weekView';
import { currentDatesOf, initialPlacements } from './reschedule';

describe('dateKind', () => {
  it('blocks the holidays even on weekdays', () => {
    for (const date of ['2026-12-24', '2026-12-25', '2026-12-31', '2027-01-01', '2027-01-02']) {
      expect(dateKind(date)).toBe('libre');
      expect(isStudyDate(date)).toBe(false);
    }
  });

  it('rests on weekends except Sunday Jan 3', () => {
    expect(dateKind('2026-12-12')).toBe('fin-de-semana');
    expect(dateKind('2026-12-13')).toBe('fin-de-semana');
    expect(dateKind('2027-01-03')).toBe('estudio');
  });

  it('allows extra Saturdays when enabled, but never on a holiday', () => {
    expect(isStudyDate('2026-12-12', { extraSaturdays: true })).toBe(true);
    expect(isStudyDate('2027-01-02', { extraSaturdays: true })).toBe(false);
  });

  it('treats Dec 16 as a half day of 180 minutes', () => {
    expect(dateKind('2026-12-16')).toBe('media-jornada');
    expect(capacityOf('2026-12-16')).toBe(180);
    expect(capacityOf('2026-12-15')).toBe(360);
    expect(capacityOf('2026-12-25')).toBe(0);
  });
});

describe('weekly table columns', () => {
  const dates = currentDatesOf(initialPlacements());

  it('shows Monday to Friday and hides plain weekends', () => {
    const cols = weekColumns('2026-12-07', dates);
    expect(cols.map((c) => c.date)).toEqual(['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11']);
    expect(cols.at(-1)?.dayId).toBe('d01');
  });

  it('shows Sunday Jan 3 because it holds a jornada', () => {
    const cols = weekColumns('2026-12-28', dates);
    expect(cols.at(-1)).toMatchObject({ date: '2027-01-03', dayId: 'd13' });
    expect(cols.find((c) => c.date === '2026-12-31')?.kind).toBe('libre');
  });

  it('spans from the plan start to the deadline week', () => {
    expect(planWeeks(dates)).toEqual(['2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04']);
  });
});
