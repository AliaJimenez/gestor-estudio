import type { IsoDate } from '../data/types';
import type { Closure } from './closure';
import { focusMinutes, type DayLog } from './dayLog';
import { jornadaOf } from './jornada';
import { placedDays, type Placements } from './reschedule';
import { realBlockMinutes } from './stats';
import { addDays } from './time';

/* Error log and weekly summary. */

export interface ErrorEntry {
  id: string;
  date: IsoDate;
  topic: string;
  whatFailed: string;
  cause: string;
  fix: string;
}

/** Card built from an error: the question asks for the failure, the answer gives cause and fix. */
export function errorToCard(e: ErrorEntry): { front: string; back: string } {
  return {
    front: `${e.topic}: ${e.whatFailed}. ¿Por qué pasa y cómo se arregla?`,
    back: `Causa: ${e.cause}\nArreglo: ${e.fix}`,
  };
}

export function errorTopics(errors: readonly ErrorEntry[]): string[] {
  return [...new Set(errors.map((e) => e.topic.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
}

export function filterErrors(errors: readonly ErrorEntry[], topic: string): ErrorEntry[] {
  const list = topic ? errors.filter((e) => e.topic.trim() === topic) : [...errors];
  return list.sort((a, b) => b.date.localeCompare(a.date));
}

export interface WeekSummary {
  weekStart: IsoDate;
  /** Time in finished blocks (real start to "terminé", minus pauses). */
  realMinutes: number;
  focusMinutes: number;
  closures: number;
  averageEnergy?: number;
  /** Topics you rated lowest in the closures (3 or less), weakest first. */
  weakTopics: { title: string; rating: number }[];
  /** Topics with most errors logged this week. */
  errorTopics: { topic: string; count: number }[];
}

/** Summary of one week (Monday to Sunday), by the jornadas' current dates. */
export function weeklySummary(
  weekStart: IsoDate,
  placements: Placements,
  logs: Record<string, DayLog>,
  closures: Record<string, Closure>,
  errors: readonly ErrorEntry[],
): WeekSummary {
  const weekEnd = addDays(weekStart, 6);
  const inWeek = (d: IsoDate) => d >= weekStart && d <= weekEnd;
  const dayIds = placedDays(placements)
    .filter((p) => inWeek(p.date))
    .map((p) => p.dayId);

  let realMinutes = 0;
  let focus = 0;
  for (const id of dayIds) {
    const j = jornadaOf(placements, id);
    if (j) realMinutes += realBlockMinutes(j, logs[id]);
    focus += focusMinutes(logs[id]);
  }

  const weekClosures = dayIds.map((id) => closures[id]).filter((c): c is Closure => !!c);
  const averageEnergy =
    weekClosures.length > 0
      ? Math.round((weekClosures.reduce((s, c) => s + c.energy, 0) / weekClosures.length) * 10) / 10
      : undefined;

  const weakTopics = weekClosures
    .flatMap((c) => c.ratings)
    .filter((r) => r.rating <= 3)
    .sort((a, b) => a.rating - b.rating)
    .slice(0, 3)
    .map(({ title, rating }) => ({ title, rating }));

  const counts = new Map<string, number>();
  for (const e of errors) if (inWeek(e.date)) counts.set(e.topic.trim(), (counts.get(e.topic.trim()) ?? 0) + 1);
  const errorTopicsList = [...counts.entries()]
    .map(([topic, count]) => ({ topic, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  return {
    weekStart,
    realMinutes,
    focusMinutes: focus,
    closures: weekClosures.length,
    averageEnergy,
    weakTopics,
    errorTopics: errorTopicsList,
  };
}
