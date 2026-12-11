import type { Block, Day } from '../data/types';
import { parseClock } from './time';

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
export function plannedSchedule(day: Day): TimedBlock[] {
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
export function studyMinutes(day: Day): number {
  return day.blocks.reduce((sum, b) => sum + b.durationMin, 0);
}
