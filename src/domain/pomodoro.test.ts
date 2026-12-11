import { describe, expect, it } from 'vitest';
import { PLAN } from '../data/plan';
import {
  createRun,
  pauseRun,
  phaseLabel,
  phaseProgress,
  remainingMs,
  resumeRun,
  skipPhase,
  splitCycles,
  startPhase,
  tick,
  totalMinutes,
  type PomodoroConfig,
} from './pomodoro';

const MIN = 60_000;
const minutes = (d: number, c?: PomodoroConfig) => splitCycles(d, c).map((p) => p.minutes);

describe('splitCycles', () => {
  it('splits 120 min with 50/10 into 50, 10, 50, 10', () => {
    expect(minutes(120)).toEqual([50, 10, 50, 10]);
    expect(splitCycles(120).map((p) => p.kind)).toEqual(['enfoque', 'descanso', 'enfoque', 'descanso']);
  });

  it('turns a long leftover into a final shorter focus', () => {
    expect(minutes(150)).toEqual([50, 10, 50, 10, 30]);
    expect(minutes(30)).toEqual([30]);
    expect(minutes(90)).toEqual([50, 10, 30]);
  });

  it('adds a leftover under 10 min to the previous focus', () => {
    expect(minutes(125)).toEqual([50, 10, 55, 10]);
    expect(minutes(65)).toEqual([55, 10]);
  });

  it('supports other presets', () => {
    expect(minutes(60, { focusMin: 25, breakMin: 5 })).toEqual([25, 5, 25, 5]);
    expect(minutes(180, { focusMin: 90, breakMin: 15 })).toEqual([90, 15, 75]);
    expect(minutes(120, { focusMin: 90, breakMin: 15 })).toEqual([90, 15, 15]);
  });

  it('always adds up to the block duration', () => {
    const configs: PomodoroConfig[] = [
      { focusMin: 25, breakMin: 5 },
      { focusMin: 50, breakMin: 10 },
      { focusMin: 90, breakMin: 15 },
      { focusMin: 40, breakMin: 0 },
      { focusMin: 7, breakMin: 3 },
    ];
    for (const config of configs) {
      for (let d = 1; d <= 300; d++) expect(totalMinutes(splitCycles(d, config))).toBe(d);
    }
  });

  it('adds up for every block of the real plan', () => {
    for (const day of PLAN) for (const b of day.blocks) expect(totalMinutes(splitCycles(b.durationMin))).toBe(b.durationMin);
  });
});

describe('Pomodoro run (real clock)', () => {
  const T0 = Date.parse('2026-12-11T13:00:00Z');
  const fresh = () => createRun('d01', 'd01-b1', splitCycles(120)); // 50,10,50,10

  it('waits for the goal, then counts down from timestamps', () => {
    const run = fresh();
    expect(run.status).toBe('esperando');
    expect(phaseLabel(run)).toBe('Enfoque 1 de 2');
    const started = startPhase(run, T0, 'Leer Everyday Types');
    expect(started.goal).toBe('Leer Everyday Types');
    expect(remainingMs(started, T0 + 20 * MIN)).toBe(30 * MIN);
    expect(phaseProgress(started, T0 + 25 * MIN)).toBe(0.5);
  });

  it('ends the focus and starts the break on its own', () => {
    const started = startPhase(fresh(), T0, 'x');
    const { run, events } = tick(started, T0 + 51 * MIN);
    expect(events).toEqual([{ type: 'focusEnded', cycle: 1, minutes: 50, goal: 'x', skipped: false, at: T0 + 50 * MIN }]);
    expect(phaseLabel(run)).toBe('Descanso');
    expect(run.status).toBe('corriendo');
    expect(remainingMs(run, T0 + 51 * MIN)).toBe(9 * MIN);
  });

  it('catches up after the screen was locked: focus and break end, then it waits', () => {
    const started = startPhase(fresh(), T0);
    const { run, events } = tick(started, T0 + 90 * MIN);
    expect(events.map((e) => e.type)).toEqual(['focusEnded', 'breakEnded']);
    expect(run.status).toBe('esperando');
    expect(phaseLabel(run)).toBe('Enfoque 2 de 2');
  });

  it('does not count paused time', () => {
    let run = startPhase(fresh(), T0);
    run = pauseRun(run, T0 + 10 * MIN);
    expect(remainingMs(run, T0 + 30 * MIN)).toBe(40 * MIN); // frozen while paused
    run = resumeRun(run, T0 + 30 * MIN);
    expect(tick(run, T0 + 65 * MIN).events).toHaveLength(0);
    expect(tick(run, T0 + 70 * MIN).events[0]).toMatchObject({ type: 'focusEnded', at: T0 + 70 * MIN });
  });

  it('skipping a focus records the minutes actually spent', () => {
    const run = startPhase(fresh(), T0);
    const { run: next, events } = skipPhase(run, T0 + 20 * MIN + 30_000);
    expect(events[0]).toMatchObject({ type: 'focusEnded', minutes: 20, skipped: true });
    expect(phaseLabel(next)).toBe('Descanso');
  });

  it('finishes after the last phase', () => {
    let run = createRun('d01', 'd01-b4', splitCycles(30)); // a single 30-min focus
    run = startPhase(run, T0);
    const { run: done, events } = tick(run, T0 + 31 * MIN);
    expect(events.map((e) => e.type)).toEqual(['focusEnded', 'finished']);
    expect(done.status).toBe('terminado');
    expect(phaseLabel(done)).toBe('Listo');
  });
});
