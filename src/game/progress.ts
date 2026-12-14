import type { Episode, Story, Unit, UnitLessons } from './types';

/*
 * The path of a unit: its series episode, its stories, its levels and its code challenge.
 * Progress is a set of done step keys, so it merges well between devices.
 */

export type StepKind = 'episode' | 'story' | 'level' | 'challenge';

export interface Step {
  key: string;
  kind: StepKind;
  title: string;
  /** Story id, level id or episode id. */
  ref: string;
}

export interface UnitContent {
  unit: Unit;
  stories: Story[];
  lessons: UnitLessons;
  episode?: Episode;
}

export const stepKey = (unitId: string, kind: StepKind, ref: string) => `${unitId}/${kind}/${ref}`;

/** Steps of a unit in playing order. */
export function unitSteps(c: UnitContent): Step[] {
  const id = c.unit.id;
  const steps: Step[] = [];
  if (c.episode) steps.push({ key: stepKey(id, 'episode', c.episode.id), kind: 'episode', title: `Episodio ${c.episode.episode}: ${c.episode.title}`, ref: c.episode.id });
  // Stories and levels alternate: watch a story, then practice it.
  const levels = c.lessons.levels;
  const perLevel = Math.ceil(c.stories.length / Math.max(1, levels.length));
  levels.forEach((level, li) => {
    for (const s of c.stories.slice(li * perLevel, (li + 1) * perLevel)) steps.push({ key: stepKey(id, 'story', s.id), kind: 'story', title: s.title, ref: s.id });
    steps.push({ key: stepKey(id, 'level', level.id), kind: 'level', title: level.title, ref: level.id });
  });
  steps.push({ key: stepKey(id, 'challenge', 'reto'), kind: 'challenge', title: c.lessons.challenge.title, ref: 'reto' });
  return steps;
}

/** The first step not done yet, or null when the unit is complete. */
export function nextStep(steps: Step[], done: Record<string, number>): Step | null {
  return steps.find((s) => !done[s.key]) ?? null;
}

export function unitPercent(steps: Step[], done: Record<string, number>): number {
  if (steps.length === 0) return 0;
  return Math.round((steps.filter((s) => done[s.key]).length / steps.length) * 100);
}

/** Days in a row (ending today, or yesterday if today has no XP yet) with at least one XP. */
export function streak(xpByDay: Record<string, number>, today: string): number {
  const prev = (d: string) => {
    const t = new Date(`${d}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() - 1);
    return t.toISOString().slice(0, 10);
  };
  let day = (xpByDay[today] ?? 0) > 0 ? today : prev(today);
  let n = 0;
  while ((xpByDay[day] ?? 0) > 0) {
    n++;
    day = prev(day);
  }
  return n;
}

/** Level shown on the profile: grows slowly so it keeps feeling reachable. */
export function playerLevel(xp: number): { level: number; into: number; size: number } {
  let level = 1;
  let size = 50;
  let left = xp;
  while (left >= size) {
    left -= size;
    level++;
    size = 50 + (level - 1) * 25;
  }
  return { level, into: left, size };
}
