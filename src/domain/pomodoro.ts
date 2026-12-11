/*
 * Pomodoro inside a study block.
 *
 * 1) splitCycles: divides a block into focus/break phases that add up EXACTLY to the
 *    block's duration.
 * 2) A small state machine (PomodoroRun) driven by the real clock: every function takes
 *    `now` (epoch ms) and computes the state from timestamps, never from counted ticks.
 *    That way the timer stays right after the tab sleeps or the screen locks.
 */

export type PhaseKind = 'enfoque' | 'descanso';

export interface Phase {
  kind: PhaseKind;
  minutes: number;
  /** 1-based number of the focus cycle this phase belongs to. */
  cycle: number;
}

export interface PomodoroConfig {
  focusMin: number;
  breakMin: number;
}

export const PRESETS: readonly PomodoroConfig[] = [
  { focusMin: 25, breakMin: 5 },
  { focusMin: 50, breakMin: 10 },
  { focusMin: 90, breakMin: 15 },
];

export const DEFAULT_POMODORO: PomodoroConfig = { focusMin: 50, breakMin: 10 };

/** Leftover focus shorter than this is added to the previous focus instead of standing alone. */
export const MIN_LAST_FOCUS = 10;

/**
 * Splits a block into phases.
 *   - As many full "focus + break" cycles as fit.
 *   - Whatever is left becomes a final, shorter focus (no break after it).
 *   - If that leftover is under 10 min, it is added to the previous focus instead.
 * Examples with 50/10: 120 -> 50,10,50,10 · 150 -> 50,10,50,10,30 · 125 -> 50,10,55,10 · 30 -> 30
 */
export function splitCycles(durationMin: number, config: PomodoroConfig = DEFAULT_POMODORO): Phase[] {
  const { focusMin, breakMin } = config;
  if (durationMin <= 0) return [];
  if (focusMin <= 0) return [{ kind: 'enfoque', minutes: durationMin, cycle: 1 }];

  const cycleMin = focusMin + Math.max(0, breakMin);
  const fullCycles = Math.floor(durationMin / cycleMin);
  const leftover = durationMin - fullCycles * cycleMin;

  const phases: Phase[] = [];
  for (let i = 1; i <= fullCycles; i++) {
    phases.push({ kind: 'enfoque', minutes: focusMin, cycle: i });
    if (breakMin > 0) phases.push({ kind: 'descanso', minutes: breakMin, cycle: i });
  }

  if (leftover > 0) {
    const lastFocus = [...phases].reverse().find((p) => p.kind === 'enfoque');
    if (leftover < MIN_LAST_FOCUS && lastFocus) {
      lastFocus.minutes += leftover;
    } else {
      phases.push({ kind: 'enfoque', minutes: leftover, cycle: fullCycles + 1 });
    }
  }
  return phases;
}

export function totalMinutes(phases: readonly Phase[]): number {
  return phases.reduce((s, p) => s + p.minutes, 0);
}

export function focusCount(phases: readonly Phase[]): number {
  return phases.filter((p) => p.kind === 'enfoque').length;
}

// ---------------------------------------------------------------------------
// State machine
// ---------------------------------------------------------------------------

/**
 *   esperando  waiting for the user to start the next focus (after answering the goal question)
 *   corriendo  the current phase is running
 *   pausado    paused in the middle of a phase
 *   terminado  every phase is done
 */
export type RunStatus = 'esperando' | 'corriendo' | 'pausado' | 'terminado';

export interface PomodoroRun {
  dayId: string;
  blockId: string;
  phases: Phase[];
  index: number;
  status: RunStatus;
  /** Epoch ms when the current phase started running. */
  phaseStart?: number;
  /** Paused time inside the current phase (ms). */
  pausedMs: number;
  /** Epoch ms when the current pause began. */
  pausedAt?: number;
  /** "¿Qué voy a lograr en estos N minutos?" for the current focus. */
  goal?: string;
}

export type RunEvent =
  | { type: 'focusEnded'; cycle: number; minutes: number; goal?: string; skipped: boolean; at: number }
  | { type: 'breakEnded'; at: number }
  | { type: 'finished'; at: number };

export interface Step {
  run: PomodoroRun;
  events: RunEvent[];
}

const MS_PER_MIN = 60_000;

export function createRun(dayId: string, blockId: string, phases: Phase[]): PomodoroRun {
  return { dayId, blockId, phases, index: 0, status: phases.length ? 'esperando' : 'terminado', pausedMs: 0 };
}

export function currentPhase(run: PomodoroRun): Phase | undefined {
  return run.phases[run.index];
}

/** Starts the waiting phase (normally a focus, with its goal). */
export function startPhase(run: PomodoroRun, now: number, goal?: string): PomodoroRun {
  if (run.status !== 'esperando') return run;
  return { ...run, status: 'corriendo', phaseStart: now, pausedMs: 0, pausedAt: undefined, goal: goal?.trim() || undefined };
}

export function pauseRun(run: PomodoroRun, now: number): PomodoroRun {
  return run.status === 'corriendo' ? { ...run, status: 'pausado', pausedAt: now } : run;
}

export function resumeRun(run: PomodoroRun, now: number): PomodoroRun {
  if (run.status !== 'pausado' || run.pausedAt === undefined) return run;
  return { ...run, status: 'corriendo', pausedMs: run.pausedMs + (now - run.pausedAt), pausedAt: undefined };
}

/** Milliseconds of the current phase already spent (pauses excluded). */
export function elapsedMs(run: PomodoroRun, now: number): number {
  if (run.phaseStart === undefined) return 0;
  const reference = run.status === 'pausado' && run.pausedAt !== undefined ? run.pausedAt : now;
  return Math.max(0, reference - run.phaseStart - run.pausedMs);
}

export function remainingMs(run: PomodoroRun, now: number): number {
  const phase = currentPhase(run);
  if (!phase) return 0;
  return Math.max(0, phase.minutes * MS_PER_MIN - elapsedMs(run, now));
}

/** 0..1 progress of the current phase, for the ring. */
export function phaseProgress(run: PomodoroRun, now: number): number {
  const phase = currentPhase(run);
  if (!phase || phase.minutes === 0) return 0;
  return Math.min(1, elapsedMs(run, now) / (phase.minutes * MS_PER_MIN));
}

/** "Enfoque 1 de 2" / "Descanso" / "Listo". */
export function phaseLabel(run: PomodoroRun): string {
  const phase = currentPhase(run);
  if (run.status === 'terminado' || !phase) return 'Listo';
  if (phase.kind === 'descanso') return 'Descanso';
  return `Enfoque ${phase.cycle} de ${focusCount(run.phases)}`;
}

/**
 * Closes the current phase at instant `at` and moves on:
 * after a focus the break starts right away; after a break we wait for the user.
 */
function completePhase(run: PomodoroRun, at: number, focusMinutes: number, skipped: boolean): Step {
  const phase = currentPhase(run)!;
  const events: RunEvent[] = [];
  if (phase.kind === 'enfoque') {
    events.push({ type: 'focusEnded', cycle: phase.cycle, minutes: focusMinutes, goal: run.goal, skipped, at });
  } else {
    events.push({ type: 'breakEnded', at });
  }

  const nextIndex = run.index + 1;
  const base = { ...run, index: nextIndex, pausedMs: 0, pausedAt: undefined, goal: undefined };
  if (nextIndex >= run.phases.length) {
    events.push({ type: 'finished', at });
    return { run: { ...base, index: run.index, status: 'terminado', phaseStart: undefined }, events };
  }
  if (run.phases[nextIndex].kind === 'descanso') {
    return { run: { ...base, status: 'corriendo', phaseStart: at }, events };
  }
  return { run: { ...base, status: 'esperando', phaseStart: undefined }, events };
}

/**
 * Brings the run up to `now`. Several phases can end at once (e.g. the screen was
 * locked for an hour), so this loops until the current phase is still running.
 */
export function tick(run: PomodoroRun, now: number): Step {
  let current = run;
  const events: RunEvent[] = [];
  while (current.status === 'corriendo' && current.phaseStart !== undefined) {
    const phase = currentPhase(current)!;
    const end = current.phaseStart + phase.minutes * MS_PER_MIN + current.pausedMs;
    if (now < end) break;
    const step = completePhase(current, end, phase.minutes, false);
    current = step.run;
    events.push(...step.events);
  }
  return { run: current, events };
}

/** "Saltar": ends the current phase now. A skipped focus records the minutes actually spent. */
export function skipPhase(run: PomodoroRun, now: number): Step {
  if (run.status === 'terminado') return { run, events: [] };
  const spent = Math.floor(elapsedMs(run, now) / MS_PER_MIN);
  return completePhase(run, now, spent, true);
}
