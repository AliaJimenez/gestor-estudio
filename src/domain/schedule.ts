import type { Block, Day } from '../data/types';
import { blockDoneAt, pauses, type DayLog } from './dayLog';
import { formatDuration, parseClock } from './time';

/** A block placed on the clock. All times are minutes since local midnight. */
export interface TimedBlock {
  block: Block;
  start: number;
  end: number;
  /** End of the break that follows the block (equal to `end` when there is no break). */
  breakEnd: number;
}

/**
 * Lays blocks out back to back starting at `startMin`, keeping every duration and break.
 * This is the building block for both the planned and the projected schedule.
 */
export function layoutBlocks(blocks: readonly Block[], startMin: number): TimedBlock[] {
  const result: TimedBlock[] = [];
  let cursor = startMin;
  for (const block of blocks) {
    const start = cursor;
    const end = start + block.durationMin;
    const breakEnd = end + block.breakAfterMin;
    result.push({ block, start, end, breakEnd });
    cursor = breakEnd;
  }
  return result;
}

/** The original schedule of a day, as written in the plan. */
export function plannedSchedule(day: Pick<Day, 'blocks' | 'plannedStart'>): TimedBlock[] {
  return layoutBlocks(day.blocks, parseClock(day.plannedStart));
}

/**
 * When the day's study ends. The break after the last block does not count:
 * once the last block is done, the day is done.
 */
export function scheduleEnd(timeline: readonly TimedBlock[]): number {
  return timeline.length === 0 ? 0 : timeline[timeline.length - 1].end;
}

/** Total study minutes of a day (breaks excluded). */
export function studyMinutes(day: Pick<Day, 'blocks'>): number {
  return day.blocks.reduce((sum, b) => sum + b.durationMin, 0);
}

// ---------------------------------------------------------------------------
// Projected schedule: the plan re-anchored to what really happened today.
// ---------------------------------------------------------------------------

/** "Comprimir pausas" never shortens a break below this. */
export const MIN_COMPRESSED_BREAK = 15;

export type BlockStatus = 'hecho' | 'en-curso' | 'pendiente';

/** What is happening right now. */
export type DayPhase = 'sin-empezar' | 'bloque' | 'descanso' | 'pausado' | 'terminado';

export interface ProjectedBlock extends TimedBlock {
  status: BlockStatus;
  plannedStart: number;
  plannedEnd: number;
  /** Effective break after the block (may be shorter when breaks are compressed). */
  breakMin: number;
}

export interface Projection {
  blocks: ProjectedBlock[];
  phase: DayPhase;
  /** Index of the block in progress, or of the next block during a break. Null when done. */
  currentIndex: number | null;
  projectedEnd: number;
  plannedEnd: number;
  /** projectedEnd - plannedEnd. Positive = late, negative = ahead. */
  deltaMin: number;
}

type Pause = { from: number; to?: number };

/**
 * Moves forward `minutes` of working time from `from`. Every pause that begins inside
 * the window pushes the end later by its length. An open pause (no `to`) lasts until `now`.
 * A pause that started before `from` and is still going counts only its remaining part.
 */
function advance(from: number, minutes: number, allPauses: readonly Pause[], now: number): number {
  let end = from + minutes;
  for (const p of allPauses) {
    const pauseEnd = p.to ?? Math.max(now, p.from);
    if (pauseEnd <= p.from) continue;
    if (p.from < from) {
      if (pauseEnd > from) end += pauseEnd - from;
    } else if (p.from < end) {
      end += pauseEnd - p.from;
    }
  }
  return end;
}

/**
 * Recalculates the day from the real start time, finished blocks and pauses.
 * Durations and breaks are kept; only the anchors move.
 *
 * Rules:
 *  - Not started: returns the planned schedule.
 *  - A finished block ends when the user said so; the next block starts after its break.
 *  - The block in progress never ends before `now` (if it runs over, the day runs over).
 *  - Pauses push everything after them.
 *  - With compressBreaks, breaks longer than 15 min that have not finished yet become 15 min.
 *
 * @param day   blocks and planned start of the jornada
 * @param log   what happened today
 * @param now   minutes since local midnight
 */
export function projectSchedule(day: Pick<Day, 'blocks' | 'plannedStart'>, log: DayLog, now: number): Projection {
  const planned = plannedSchedule(day);
  const plannedEnd = scheduleEnd(planned);

  if (log.actualStart === undefined) {
    return {
      blocks: planned.map((t) => ({
        ...t,
        status: 'pendiente',
        plannedStart: t.start,
        plannedEnd: t.end,
        breakMin: t.block.breakAfterMin,
      })),
      phase: 'sin-empezar',
      currentIndex: planned.length > 0 ? 0 : null,
      projectedEnd: plannedEnd,
      plannedEnd,
      deltaMin: 0,
    };
  }

  const allPauses = pauses(log);
  const blocks: ProjectedBlock[] = [];
  let cursor = log.actualStart;
  let currentIndex: number | null = null;

  day.blocks.forEach((block, i) => {
    const start = cursor;
    const doneAt = blockDoneAt(log, block.id);
    let end: number;
    let status: BlockStatus;

    if (doneAt !== undefined) {
      end = Math.max(start, doneAt);
      status = 'hecho';
    } else {
      end = advance(start, block.durationMin, allPauses, now);
      if (currentIndex === null) {
        currentIndex = i;
        // The first unfinished block: if it has begun and runs over, it ends no earlier than now.
        if (start <= now) end = Math.max(end, now);
        status = start <= now ? 'en-curso' : 'pendiente';
      } else {
        status = 'pendiente';
      }
    }

    const nominalBreak = block.breakAfterMin;
    const canCompress = log.compressBreaks && nominalBreak > MIN_COMPRESSED_BREAK && end + nominalBreak > now;
    const breakMin = canCompress ? MIN_COMPRESSED_BREAK : nominalBreak;
    const breakEnd = advance(end, breakMin, allPauses, now);

    blocks.push({
      block,
      start,
      end,
      breakEnd,
      status,
      plannedStart: planned[i].start,
      plannedEnd: planned[i].end,
      breakMin,
    });
    cursor = breakEnd;
  });

  const projectedEnd = scheduleEnd(blocks);
  return {
    blocks,
    phase: phaseOf(blocks, currentIndex, log, now),
    currentIndex,
    projectedEnd,
    plannedEnd,
    deltaMin: Math.round(projectedEnd - plannedEnd),
  };
}

function phaseOf(blocks: ProjectedBlock[], currentIndex: number | null, log: DayLog, now: number): DayPhase {
  if (currentIndex === null) return 'terminado';
  if (log.events.some((e) => e.kind === 'pause' && e.to === undefined)) return 'pausado';
  if (log.actualStart !== undefined && now < log.actualStart) return 'sin-empezar';
  return blocks[currentIndex].status === 'en-curso' ? 'bloque' : 'descanso';
}

/** "Vas 55 min tarde" / "Vas a tiempo" / "Vas 10 min adelantada". */
export function statusLine(deltaMin: number): string {
  const rounded = Math.round(deltaMin);
  if (Math.abs(rounded) <= 1) return 'Vas a tiempo';
  return rounded > 0 ? `Vas ${formatDuration(rounded)} tarde` : `Vas ${formatDuration(-rounded)} adelantada`;
}

/** True when the projected end goes past the user's daily limit (e.g. 20:00). */
export function exceedsLimit(projection: Projection, limitMin: number): boolean {
  return projection.projectedEnd > limitMin;
}
