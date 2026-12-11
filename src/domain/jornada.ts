import { findDay } from '../data/plan';
import type { Day, IsoDate } from '../data/types';
import { doneBlockIds, EMPTY_LOG, type DayLog } from './dayLog';
import { projectSchedule, type ProjectedBlock } from './schedule';
import { dayOnDate, effectiveBlocks, type EffectiveBlock, type Placements } from './reschedule';

/** A plan day as it stands now: its current date and the blocks it really has. */
export interface Jornada {
  day: Day;
  date: IsoDate | null;
  blocks: EffectiveBlock[];
}

export function jornadaOf(placements: Placements, dayId: string): Jornada | undefined {
  const day = findDay(dayId);
  const placement = placements[dayId];
  if (!day || !placement) return undefined;
  return { day, date: placement.date, blocks: effectiveBlocks(day, placement) };
}

export function jornadaOnDate(placements: Placements, date: IsoDate): Jornada | undefined {
  const dayId = dayOnDate(placements, date);
  return dayId ? jornadaOf(placements, dayId) : undefined;
}

/** Input for projectSchedule: the jornada's effective blocks with the plan's start time. */
export function scheduleInput(j: Jornada): Pick<Day, 'blocks' | 'plannedStart'> {
  return { blocks: j.blocks.map((b) => b.block), plannedStart: j.day.plannedStart };
}

export type DayStatus = 'futuro' | 'hoy' | 'pendiente' | 'pendiente-validar' | 'completado' | 'fusionada';

/**
 * Where a jornada stands:
 *   completado         closed with the day closure (the only way to complete a day)
 *   pendiente-validar  every block done, closure missing
 *   pendiente          its date has passed without completing it
 */
export function dayStatus(j: Jornada, log: DayLog | undefined, today: IsoDate): DayStatus {
  if (log?.closedAt) return 'completado';
  const done = doneBlockIds(log);
  if (j.blocks.length > 0 && j.blocks.every((b) => done.has(b.block.id))) return 'pendiente-validar';
  if (j.date === null) return 'fusionada';
  if (j.date < today) return 'pendiente';
  return j.date === today ? 'hoy' : 'futuro';
}

/**
 * Times to display for a jornada: the live projection on its own date once started,
 * the planned layout otherwise. Days that are not today are never recalculated.
 */
export function jornadaTimeline(j: Jornada, log: DayLog | undefined, today: IsoDate, nowMin: number): ProjectedBlock[] {
  const live = j.date === today && log?.actualStart !== undefined;
  return projectSchedule(scheduleInput(j), live && log ? log : EMPTY_LOG, nowMin).blocks;
}
