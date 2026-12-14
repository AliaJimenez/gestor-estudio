import { breakAction } from '../data/breakActions';
import type { IsoDate } from '../data/types';
import { BLOCK_TYPE_LABEL } from '../domain/blocks';
import { openPause, type DayLog } from '../domain/dayLog';
import { scheduleInput, type Jornada } from '../domain/jornada';
import { currentPhase, focusCount, type PomodoroRun } from '../domain/pomodoro';
import { projectSchedule } from '../domain/schedule';
import { localMinutes, toInstant } from '../domain/time';

/*
 * Notifications the server should send, computed from the current state.
 * Every device computes the same list from the same synced state, so it does not matter
 * which one sends it. Ids include the time, so a moved event gets a new id.
 */

export interface AlertEvent {
  id: string;
  /** Epoch ms. */
  at: number;
  title: string;
  body: string;
  tag: string;
}

const MIN_AHEAD_MS = 20_000;

/** End-of-phase alerts for a running Pomodoro (the current phase, and the automatic break after a focus). */
export function pomodoroAlerts(run: PomodoroRun | null, nowMs: number): AlertEvent[] {
  if (!run || run.status !== 'corriendo' || run.phaseStart === undefined) return [];
  const phase = currentPhase(run);
  if (!phase) return [];
  const end = run.phaseStart + phase.minutes * 60_000 + run.pausedMs;
  const alerts: AlertEvent[] = [];

  if (phase.kind === 'enfoque') {
    const next = run.phases[run.index + 1];
    alerts.push({
      id: `pomo-${run.blockId}-${run.index}-${end}`,
      at: end,
      title: `Fin del enfoque ${phase.cycle} de ${focusCount(run.phases)}`,
      body: next?.kind === 'descanso' ? `Descanso de ${next.minutes} min. ${breakAction(run.index + 1)}` : 'Terminaste los ciclos de este bloque.',
      tag: 'pomodoro',
    });
    if (next?.kind === 'descanso') {
      const breakEnd = end + next.minutes * 60_000;
      alerts.push({
        id: `pomo-${run.blockId}-${run.index + 1}-${breakEnd}`,
        at: breakEnd,
        title: 'Fin del descanso',
        body: 'Vuelve y define qué vas a lograr en el siguiente enfoque.',
        tag: 'pomodoro',
      });
    }
  } else {
    alerts.push({
      id: `pomo-${run.blockId}-${run.index}-${end}`,
      at: end,
      title: 'Fin del descanso',
      body: 'Vuelve y define qué vas a lograr en el siguiente enfoque.',
      tag: 'pomodoro',
    });
  }
  return alerts.filter((a) => a.at > nowMs + MIN_AHEAD_MS);
}

/**
 * Block alerts for today's jornada once started: when the current block's time is up and,
 * during a break, when the next block starts. Nothing while the day is paused.
 */
export function blockAlerts(j: Jornada | undefined, log: DayLog | undefined, today: IsoDate, nowMs: number): AlertEvent[] {
  if (!j || j.date !== today || !log || log.actualStart === undefined || log.closedAt || openPause(log)) return [];
  const nowMin = localMinutes(new Date(nowMs));
  const projection = projectSchedule(scheduleInput(j), log, nowMin);
  if (projection.currentIndex === null) return [];
  const current = projection.blocks[projection.currentIndex];
  const at = (minutes: number) => toInstant(today, minutes).getTime();
  const label = BLOCK_TYPE_LABEL[current.block.type];
  const alerts: AlertEvent[] = [];

  if (projection.phase === 'bloque') {
    alerts.push({
      id: `block-end-${current.block.id}-${at(current.end)}`,
      at: at(current.end),
      title: `Terminó el tiempo de ${label}`,
      body: `${current.block.title}. Si ya acabaste, toca «Terminé este bloque».`,
      tag: 'bloque',
    });
  } else if (projection.phase === 'descanso') {
    alerts.push({
      id: `block-start-${current.block.id}-${at(current.start)}`,
      at: at(current.start),
      title: `Empieza ${label}`,
      body: current.block.title,
      tag: 'bloque',
    });
  }
  return alerts.filter((a) => a.at > nowMs + MIN_AHEAD_MS);
}

export function computeAlerts(input: {
  run: PomodoroRun | null;
  jornada: Jornada | undefined;
  log: DayLog | undefined;
  today: IsoDate;
  nowMs: number;
}): AlertEvent[] {
  return [
    ...pomodoroAlerts(input.run, input.nowMs),
    ...blockAlerts(input.jornada, input.log, input.today, input.nowMs),
  ].sort((a, b) => a.at - b.at);
}
