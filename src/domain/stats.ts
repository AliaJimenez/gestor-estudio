import { PHASES } from '../data/phases';
import { PLAN } from '../data/plan';
import type { IsoDate } from '../data/types';
import { DEFAULT_RULES, isStudyDate, type CalendarRules } from './calendar';
import { focusMinutes, pauses, type DayLog } from './dayLog';
import { scheduleInput, type Jornada } from './jornada';
import { projectSchedule } from './schedule';
import { addDays } from './time';

/*
 * Numbers for the Progress screen. All pure, all derived from the logs.
 */

/** "d01-b2~rec~cap" -> "d01-b2": recovery copies count for the original block. */
export function originalBlockId(id: string): string {
  return id.split('~')[0];
}

/** Original block ids finished anywhere (in their own jornada or as recovery elsewhere). */
export function finishedOriginalBlocks(logs: Record<string, DayLog>): Set<string> {
  const ids = new Set<string>();
  for (const log of Object.values(logs)) {
    for (const e of log.events) if (e.kind === 'blockDone') ids.add(originalBlockId(e.blockId));
  }
  return ids;
}

export interface Progress {
  blocksDone: number;
  blocksTotal: number;
  daysClosed: number;
  daysTotal: number;
}

function progressFor(dayIds: readonly string[], logs: Record<string, DayLog>, finished: Set<string>): Progress {
  const days = PLAN.filter((d) => dayIds.includes(d.id));
  const blocks = days.flatMap((d) => d.blocks);
  return {
    blocksDone: blocks.filter((b) => finished.has(b.id)).length,
    blocksTotal: blocks.length,
    daysClosed: days.filter((d) => logs[d.id]?.closedAt).length,
    daysTotal: days.length,
  };
}

export function totalProgress(logs: Record<string, DayLog>): Progress {
  return progressFor(
    PLAN.map((d) => d.id),
    logs,
    finishedOriginalBlocks(logs),
  );
}

export function phaseProgress(logs: Record<string, DayLog>): { id: string; title: string; progress: Progress }[] {
  const finished = finishedOriginalBlocks(logs);
  return PHASES.map((p) => ({ id: p.id, title: p.title, progress: progressFor(p.dayIds, logs, finished) }));
}

/**
 * Real minutes spent in finished blocks of a jornada: from the block's real start to
 * the moment it was marked done, minus pauses inside it.
 */
export function realBlockMinutes(j: Jornada, log: DayLog | undefined): number {
  if (!log || log.actualStart === undefined) return 0;
  // "now" far in the future: only finished blocks are counted anyway.
  const projection = projectSchedule(scheduleInput(j), log, 48 * 60);
  const allPauses = pauses(log);
  let total = 0;
  for (const pb of projection.blocks) {
    if (pb.status !== 'hecho') continue;
    const paused = allPauses.reduce((sum, p) => {
      const to = p.to ?? p.from;
      const overlap = Math.min(to, pb.end) - Math.max(p.from, pb.start);
      return sum + Math.max(0, overlap);
    }, 0);
    total += Math.max(0, pb.end - pb.start - paused);
  }
  return total;
}

export function totalFocusMinutes(logs: Record<string, DayLog>): number {
  return Object.values(logs).reduce((s, log) => s + focusMinutes(log), 0);
}

/**
 * Consecutive study days with activity, counting back from today.
 * Today counts if there was activity; if not, the streak is not broken yet (the day is not over).
 * Days off and weekends are skipped: they neither add to nor break the streak.
 */
export function computeStreak(activeDates: ReadonlySet<IsoDate>, today: IsoDate, rules: CalendarRules = DEFAULT_RULES): number {
  let streak = 0;
  let date = today;
  if (!activeDates.has(today)) date = addDays(today, -1);
  for (let guard = 0; guard < 400; guard++, date = addDays(date, -1)) {
    if (activeDates.has(date)) {
      streak++;
      continue;
    }
    if (isStudyDate(date, rules)) break;
  }
  return streak;
}

export function allActiveDates(logs: Record<string, DayLog>): Set<IsoDate> {
  return new Set(Object.values(logs).flatMap((l) => l.activeDates ?? []));
}
