import type { Question, QuestionCategory } from '../data/questionBank';

/* Pure logic of the mock interview: picking questions, full sessions and progress. */

export const ANSWER_SECONDS = 90;
export const FULL_SESSION_MINUTES = 45;
export const FULL_SESSION_QUESTIONS = 8;

export type Criterion = 'claridad' | 'estructura' | 'ejemplo' | 'tiempo';

export const CRITERIA: readonly { id: Criterion; label: string; hint: string }[] = [
  { id: 'claridad', label: 'Claridad', hint: '¿Se entiende a la primera?' },
  { id: 'estructura', label: 'Estructura', hint: '¿Tiene inicio, desarrollo y cierre?' },
  { id: 'ejemplo', label: 'Ejemplo concreto', hint: '¿Diste un caso real o de tu proyecto?' },
  { id: 'tiempo', label: 'Tiempo', hint: '¿Cerca de 90 segundos, sin quedarte corta ni pasarte?' },
];

export type Rubric = Record<Criterion, number>;

export interface MockAttempt {
  id: string;
  questionId: string;
  /** Copy of the text, so history survives edits to the bank. */
  questionText: string;
  category: QuestionCategory;
  /** ISO instant. */
  at: string;
  /** Recording length without pauses. */
  durationSec: number;
  audioId?: string;
  rubric: Rubric;
  /** Set when the answer was part of a full 45-minute session. */
  sessionId?: string;
}

export type Rng = () => number;

function pickOne<T>(items: readonly T[], rng: Rng): T | undefined {
  return items.length === 0 ? undefined : items[Math.floor(rng() * items.length) % items.length];
}

/**
 * Random question of a category, avoiding the recently answered ones.
 * When every question was answered recently, any question of the category can come up.
 */
export function pickQuestion(
  questions: readonly Question[],
  category: QuestionCategory | 'todas',
  recentIds: readonly string[],
  rng: Rng = Math.random,
): Question | undefined {
  const pool = category === 'todas' ? questions : questions.filter((q) => q.category === category);
  const fresh = pool.filter((q) => !recentIds.includes(q.id));
  return pickOne(fresh.length > 0 ? fresh : pool, rng);
}

/**
 * Eight questions for a full session, shaped like a real interview:
 * behavioral opener, four technical, one behavioral, two in English. Missing categories are
 * filled from the rest of the bank. No question repeats.
 */
export function fullSession(questions: readonly Question[], rng: Rng = Math.random): Question[] {
  const shape: QuestionCategory[] = [
    'comportamiento',
    'tecnica',
    'tecnica',
    'tecnica',
    'tecnica',
    'comportamiento',
    'ingles',
    'ingles',
  ];
  const chosen: Question[] = [];
  for (const category of shape) {
    const used = chosen.map((q) => q.id);
    const q =
      pickOne(questions.filter((x) => x.category === category && !used.includes(x.id)), rng) ??
      pickOne(questions.filter((x) => !used.includes(x.id)), rng);
    if (q) chosen.push(q);
  }
  return chosen.slice(0, FULL_SESSION_QUESTIONS);
}

export function rubricAverage(r: Rubric): number {
  return (r.claridad + r.estructura + r.ejemplo + r.tiempo) / 4;
}

function averageRubric(attempts: readonly MockAttempt[]): Rubric | undefined {
  if (attempts.length === 0) return undefined;
  const sum = (c: Criterion) => attempts.reduce((s, a) => s + a.rubric[c], 0) / attempts.length;
  const round1 = (n: number) => Math.round(n * 10) / 10;
  return {
    claridad: round1(sum('claridad')),
    estructura: round1(sum('estructura')),
    ejemplo: round1(sum('ejemplo')),
    tiempo: round1(sum('tiempo')),
  };
}

export interface MockProgress {
  count: number;
  /** Average of the first 5 answers (your starting point). */
  first?: Rubric;
  /** Average of the last 5 answers (where you are now). */
  recent?: Rubric;
}

export function mockProgress(attempts: readonly MockAttempt[]): MockProgress {
  const sorted = [...attempts].sort((a, b) => a.at.localeCompare(b.at));
  return {
    count: sorted.length,
    first: averageRubric(sorted.slice(0, 5)),
    recent: averageRubric(sorted.slice(-5)),
  };
}

/** Seconds -> "1:30"; negative values (overtime) -> "+0:12". */
export function formatSeconds(totalSeconds: number): string {
  const sign = totalSeconds < 0 ? '+' : '';
  const s = Math.abs(Math.round(totalSeconds));
  return `${sign}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
