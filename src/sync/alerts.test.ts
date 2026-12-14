import { describe, expect, it } from 'vitest';
import type { DayLog } from '../domain/dayLog';
import { jornadaOf } from '../domain/jornada';
import { createRun, pauseRun, splitCycles, startPhase } from '../domain/pomodoro';
import { initialPlacements } from '../domain/reschedule';
import { blockAlerts, computeAlerts, pomodoroAlerts } from './alerts';

const at = (time: string) => new Date(`2026-12-14T${time}:00-04:00`).getTime();
const day1 = jornadaOf(initialPlacements(), 'd01')!; // Monday Dec 14
const log = (partial: Partial<DayLog>): DayLog => ({ events: [], compressBreaks: false, ...partial });

describe('pomodoroAlerts', () => {
  const run = startPhase(createRun('d01', 'd01-b1', splitCycles(120)), at('09:00'), 'leer');

  it('alerts at the end of the focus and of the break that follows', () => {
    const alerts = pomodoroAlerts(run, at('09:10'));
    expect(alerts.map((a) => [a.title, new Date(a.at).toISOString()])).toEqual([
      ['Fin del enfoque 1 de 2', '2026-12-14T13:50:00.000Z'],
      ['Fin del descanso', '2026-12-14T14:00:00.000Z'],
    ]);
  });

  it('nothing while paused or waiting', () => {
    expect(pomodoroAlerts(pauseRun(run, at('09:10')), at('09:11'))).toEqual([]);
    expect(pomodoroAlerts(createRun('d01', 'd01-b1', splitCycles(120)), at('09:00'))).toEqual([]);
  });

  it('skips events that are about to happen (the device in front already handles them)', () => {
    expect(pomodoroAlerts(run, at('09:49') + 50_000).map((a) => a.title)).toEqual(['Fin del descanso']);
  });

  it('a different end time gives a different id', () => {
    const later = startPhase(createRun('d01', 'd01-b1', splitCycles(120)), at('09:05'));
    expect(pomodoroAlerts(later, at('09:10'))[0].id).not.toBe(pomodoroAlerts(run, at('09:10'))[0].id);
  });
});

describe('blockAlerts', () => {
  it('alerts when the current block time is up (projected from the real start)', () => {
    const alerts = blockAlerts(day1, log({ actualStart: 600 }), '2026-12-14', at('10:30'));
    expect(alerts).toHaveLength(1);
    expect(alerts[0].title).toBe('Terminó el tiempo de Teoría');
    expect(alerts[0].at).toBe(at('12:00'));
  });

  it('during a break, alerts when the next block starts', () => {
    const l = log({ actualStart: 540, events: [{ kind: 'blockDone', blockId: 'd01-b1', at: 660 }] });
    const alerts = blockAlerts(day1, l, '2026-12-14', at('11:05'));
    expect(alerts.map((a) => [a.title, a.at])).toEqual([['Empieza Práctica', at('11:15')]]);
  });

  it('nothing before the start, while paused, on another day or after closing', () => {
    expect(blockAlerts(day1, log({}), '2026-12-14', at('09:00'))).toEqual([]);
    expect(blockAlerts(day1, log({ actualStart: 540, events: [{ kind: 'pause', from: 560 }] }), '2026-12-14', at('09:30'))).toEqual([]);
    expect(blockAlerts(day1, log({ actualStart: 540 }), '2026-12-15', at('09:30'))).toEqual([]);
    expect(blockAlerts(day1, log({ actualStart: 540, closedAt: 'x' }), '2026-12-14', at('09:30'))).toEqual([]);
  });
});

describe('computeAlerts', () => {
  it('combines Pomodoro and block alerts in time order', () => {
    const run = startPhase(createRun('d01', 'd01-b1', splitCycles(120)), at('09:00'));
    const alerts = computeAlerts({ run, jornada: day1, log: log({ actualStart: 540 }), today: '2026-12-14', nowMs: at('09:10') });
    expect(alerts.map((a) => a.title)).toEqual(['Fin del enfoque 1 de 2', 'Fin del descanso', 'Terminó el tiempo de Teoría']);
  });
});
