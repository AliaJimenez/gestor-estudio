import type { IsoDate } from '../data/types';
import { doneBlockIds, type DayLog } from '../domain/dayLog';
import { jornadaTimeline, type Jornada } from '../domain/jornada';
import type { ExtraBlock } from '../domain/reschedule';
import type { ProjectedBlock } from '../domain/schedule';

/* Data helpers for the agenda view (kept apart from the components for fast refresh). */

export interface AgendaBlock extends ProjectedBlock {
  extra?: ExtraBlock;
  done: boolean;
}

export interface TimeRange {
  start: number;
  end: number;
}

/** Whole hours that contain every block (at least 09:00–16:00 so empty days look like days). */
export function agendaRange(days: readonly (readonly AgendaBlock[])[]): TimeRange {
  const blocks = days.flat();
  if (blocks.length === 0) return { start: 9 * 60, end: 16 * 60 };
  const first = Math.min(...blocks.map((b) => b.start));
  const last = Math.max(...blocks.map((b) => b.end));
  return { start: Math.floor(first / 60) * 60, end: Math.ceil(last / 60) * 60 };
}

export function hourMarks(range: TimeRange): number[] {
  const marks: number[] = [];
  for (let m = range.start; m <= range.end; m += 60) marks.push(m);
  return marks;
}

/** Blocks of a jornada ready for the agenda: live times on its own date once started, planned times otherwise. */
export function toAgendaBlocks(
  j: Jornada,
  log: DayLog | undefined,
  today: IsoDate,
  nowMin: number,
): AgendaBlock[] {
  const done = doneBlockIds(log);
  return jornadaTimeline(j, log, today, nowMin).map((t, i) => ({
    ...t,
    extra: j.blocks[i]?.extra,
    done: done.has(t.block.id),
  }));
}
