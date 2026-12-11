import { describe, expect, it } from 'vitest';
import type { DayLog } from './dayLog';
import { jornadaOf } from './jornada';
import { initialPlacements } from './reschedule';
import { computeStreak, phaseProgress, realBlockMinutes, totalFocusMinutes, totalProgress } from './stats';

const log = (partial: Partial<DayLog>): DayLog => ({ events: [], compressBreaks: false, ...partial });

describe('progress', () => {
  it('counts finished blocks, including recovery copies, per phase and in total', () => {
    const logs = {
      d01: log({ actualStart: 540, events: [{ kind: 'blockDone', blockId: 'd01-b1', at: 660 }] }),
      d02: log({ actualStart: 540, events: [{ kind: 'blockDone', blockId: 'd01-b2~rec', at: 700 }] }),
    };
    const total = totalProgress(logs);
    expect(total.blocksDone).toBe(2);
    expect(total.blocksTotal).toBe(53);
    expect(total.daysClosed).toBe(0);
    expect(phaseProgress(logs)[0]).toMatchObject({ title: 'TypeScript', progress: { blocksDone: 2, blocksTotal: 8 } });
  });

  it('only closed days count as completed', () => {
    const logs = { d01: log({ closedAt: '2026-12-11T21:00:00Z' }) };
    expect(totalProgress(logs).daysClosed).toBe(1);
  });
});

describe('real study time', () => {
  const day1 = jornadaOf(initialPlacements(), 'd01')!;

  it('measures finished blocks from real start to "terminé", minus pauses', () => {
    const l = log({
      actualStart: 540, // 09:00
      events: [
        { kind: 'pause', from: 600, to: 615 }, // 10:00-10:15
        { kind: 'blockDone', blockId: 'd01-b1', at: 660 }, // 11:00
      ],
    });
    expect(realBlockMinutes(day1, l)).toBe(105);
  });

  it('is zero for a day that has not started', () => {
    expect(realBlockMinutes(day1, undefined)).toBe(0);
  });

  it('adds up Pomodoro focus minutes', () => {
    const logs = {
      d01: log({ events: [{ kind: 'focus', id: 'd01-b1#1', blockId: 'd01-b1', minutes: 50, at: 590 }] }),
      d02: log({ events: [{ kind: 'focus', id: 'd02-b1#1', blockId: 'd02-b1', minutes: 20, at: 590 }] }),
    };
    expect(totalFocusMinutes(logs)).toBe(70);
  });
});

describe('streak', () => {
  it('counts consecutive study days and skips weekends', () => {
    // Fri 11, Mon 14, Tue 15 active; Sat/Sun in between do not break it.
    const active = new Set(['2026-12-11', '2026-12-14', '2026-12-15']);
    expect(computeStreak(active, '2026-12-15')).toBe(3);
  });

  it('today without activity does not break the streak yet', () => {
    expect(computeStreak(new Set(['2026-12-14']), '2026-12-15')).toBe(1);
  });

  it('a missed study day breaks it', () => {
    expect(computeStreak(new Set(['2026-12-11', '2026-12-15']), '2026-12-15')).toBe(1);
  });

  it('skips the Christmas days off', () => {
    expect(computeStreak(new Set(['2026-12-23', '2026-12-28']), '2026-12-28')).toBe(2);
  });
});
