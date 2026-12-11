import { describe, expect, it } from 'vitest';
import { PLAN } from '../data/plan';
import type { DayLog } from './dayLog';
import {
  exceedsLimit,
  plannedSchedule,
  projectSchedule,
  scheduleEnd,
  statusLine,
  studyMinutes,
  type Projection,
} from './schedule';
import { formatClock, parseClock } from './time';

const day1 = PLAN[0]; // Teoría 120 +15, Práctica 150 +45, Proyecto 60, Repaso 30
const t = parseClock;

const asText = (blocks: { start: number; end: number }[]) =>
  blocks.map((b) => `${formatClock(b.start)}-${formatClock(b.end)}`);

const log = (partial: Partial<DayLog>): DayLog => ({ events: [], compressBreaks: false, ...partial });

const end = (p: Projection) => formatClock(p.projectedEnd);

describe('plannedSchedule', () => {
  it('lays out a normal day from 09:00 to 16:00', () => {
    expect(asText(plannedSchedule(day1))).toEqual(['09:00-11:00', '11:15-13:45', '14:30-15:30', '15:30-16:00']);
    expect(formatClock(scheduleEnd(plannedSchedule(day1)))).toBe('16:00');
  });

  it('handles the half day of Dec 16 (two blocks, 180 study minutes)', () => {
    const day4 = PLAN.find((d) => d.originalDate === '2026-12-16')!;
    expect(asText(plannedSchedule(day4))).toEqual(['09:00-10:30', '10:45-12:15']);
    expect(studyMinutes(day4)).toBe(180);
  });

  it('handles the final day with its own durations', () => {
    expect(asText(plannedSchedule(PLAN.at(-1)!))).toEqual(['09:00-12:00', '13:00-15:00', '15:00-16:00']);
  });
});

describe('projectSchedule', () => {
  it('returns the plan when the day has not started', () => {
    const p = projectSchedule(day1, log({}), t('08:00'));
    expect(p.phase).toBe('sin-empezar');
    expect(end(p)).toBe('16:00');
    expect(p.deltaMin).toBe(0);
  });

  it('shifts everything one hour when starting at 10:00 (acceptance example)', () => {
    const p = projectSchedule(day1, log({ actualStart: t('10:00') }), t('10:00'));
    expect(asText(p.blocks)).toEqual(['10:00-12:00', '12:15-14:45', '15:30-16:30', '16:30-17:00']);
    expect(p.blocks.map((b) => formatClock(b.breakEnd))).toEqual(['12:15', '15:30', '16:30', '17:00']);
    expect(end(p)).toBe('17:00');
    expect(p.deltaMin).toBe(60);
    expect(statusLine(p.deltaMin)).toBe('Vas 1 h tarde');
    expect(p.phase).toBe('bloque');
    expect(p.currentIndex).toBe(0);
  });

  it('starting at 15:00 ends at 22:00 and passes a 20:00 limit', () => {
    const p = projectSchedule(day1, log({ actualStart: t('15:00') }), t('15:00'));
    expect(end(p)).toBe('22:00');
    expect(exceedsLimit(p, t('20:00'))).toBe(true);
    expect(exceedsLimit(projectSchedule(day1, log({ actualStart: t('09:00') }), t('09:00')), t('20:00'))).toBe(false);
  });

  it('finishing a block early pulls the rest of the day earlier', () => {
    const p = projectSchedule(
      day1,
      log({ actualStart: t('09:00'), events: [{ kind: 'blockDone', blockId: 'd01-b1', at: t('10:30') }] }),
      t('10:35'),
    );
    expect(asText(p.blocks)).toEqual(['09:00-10:30', '10:45-13:15', '14:00-15:00', '15:00-15:30']);
    expect(p.blocks[0].status).toBe('hecho');
    expect(p.phase).toBe('descanso');
    expect(p.currentIndex).toBe(1);
    expect(statusLine(p.deltaMin)).toBe('Vas 30 min adelantada');
  });

  it('finishing a block late pushes the rest of the day', () => {
    const p = projectSchedule(
      day1,
      log({ actualStart: t('09:00'), events: [{ kind: 'blockDone', blockId: 'd01-b1', at: t('11:30') }] }),
      t('11:30'),
    );
    expect(asText(p.blocks).slice(1, 2)).toEqual(['11:45-14:15']);
    expect(end(p)).toBe('16:30');
  });

  it('adds up several closed pauses', () => {
    const p = projectSchedule(
      day1,
      log({
        actualStart: t('09:00'),
        events: [
          { kind: 'pause', from: t('09:30'), to: t('09:40') },
          { kind: 'pause', from: t('10:00'), to: t('10:20') },
        ],
      }),
      t('10:30'),
    );
    expect(asText(p.blocks)[0]).toBe('09:00-11:30');
    expect(end(p)).toBe('16:30');
    expect(statusLine(p.deltaMin)).toBe('Vas 30 min tarde');
  });

  it('an open pause keeps pushing the day while it lasts', () => {
    const l = log({ actualStart: t('09:00'), events: [{ kind: 'pause', from: t('09:50') }] });
    const at10 = projectSchedule(day1, l, t('10:00'));
    expect(at10.phase).toBe('pausado');
    expect(formatClock(at10.blocks[0].end)).toBe('11:10');
    const at1030 = projectSchedule(day1, l, t('10:30'));
    expect(formatClock(at1030.blocks[0].end)).toBe('11:40');
  });

  it('a pause during a break lengthens the break', () => {
    const p = projectSchedule(
      day1,
      log({
        actualStart: t('09:00'),
        events: [
          { kind: 'blockDone', blockId: 'd01-b1', at: t('11:00') },
          { kind: 'pause', from: t('11:05'), to: t('11:25') },
        ],
      }),
      t('11:30'),
    );
    expect(formatClock(p.blocks[1].start)).toBe('11:35');
  });

  it('a block that runs over never ends before now', () => {
    const p = projectSchedule(day1, log({ actualStart: t('09:00') }), t('11:20'));
    expect(formatClock(p.blocks[0].end)).toBe('11:20');
    expect(formatClock(p.blocks[1].start)).toBe('11:35');
    expect(p.blocks[0].status).toBe('en-curso');
  });

  it('blocks without a break follow each other directly', () => {
    const p = projectSchedule(day1, log({ actualStart: t('10:00') }), t('10:00'));
    expect(p.blocks[2].breakMin).toBe(0);
    expect(p.blocks[3].start).toBe(p.blocks[2].end);
  });

  it('compressing breaks shortens long breaks to 15 min, only when switched on', () => {
    const p = projectSchedule(day1, log({ actualStart: t('10:00'), compressBreaks: true }), t('10:00'));
    expect(p.blocks.map((b) => b.breakMin)).toEqual([15, 15, 0, 0]); // lunch 45 -> 15
    expect(end(p)).toBe('16:30');
  });

  it('marks the day finished when every block is done', () => {
    const p = projectSchedule(
      day1,
      log({
        actualStart: t('09:00'),
        events: day1.blocks.map((b, i) => ({ kind: 'blockDone' as const, blockId: b.id, at: t('10:00') + i * 60 })),
      }),
      t('14:00'),
    );
    expect(p.phase).toBe('terminado');
    expect(p.currentIndex).toBeNull();
  });
});

describe('statusLine', () => {
  it('reads naturally', () => {
    expect(statusLine(55)).toBe('Vas 55 min tarde');
    expect(statusLine(0)).toBe('Vas a tiempo');
    expect(statusLine(-10)).toBe('Vas 10 min adelantada');
  });
});
