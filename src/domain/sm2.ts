import type { IsoDate } from '../data/types';
import { addDays } from './time';

/*
 * Spaced repetition, simplified SM-2 (the family of algorithms Anki uses).
 *
 * Each card keeps an "ease" (how easy it is for you, starts at 2.5) and an interval in days.
 * Answering well makes the interval grow by the ease; failing resets it.
 *   Otra vez  -> reset, ease -0.20, shown again in this session
 *   Difícil   -> interval x1.2, ease -0.15
 *   Bien      -> 1 day, then 3 days, then interval x ease
 *   Fácil     -> 3 days on a new card, otherwise interval x ease x1.3, ease +0.15
 * The first steps (1 and 3 days) are shorter than classic SM-2 (1 and 6) because the whole
 * plan lasts about three weeks.
 */

export interface Card {
  id: string;
  front: string;
  back: string;
  dayId?: string;
  blockId?: string;
  createdAt: IsoDate;
  /** Date the card is next due. */
  due: IsoDate;
  intervalDays: number;
  ease: number;
  /** Successful reviews in a row. */
  reps: number;
  lapses: number;
  lastReviewed?: IsoDate;
}

export type Grade = 'otra-vez' | 'dificil' | 'bien' | 'facil';

export const GRADES: readonly { grade: Grade; label: string }[] = [
  { grade: 'otra-vez', label: 'Otra vez' },
  { grade: 'dificil', label: 'Difícil' },
  { grade: 'bien', label: 'Bien' },
  { grade: 'facil', label: 'Fácil' },
];

export const START_EASE = 2.5;
export const MIN_EASE = 1.3;

export function newCard(id: string, front: string, back: string, today: IsoDate, link: { dayId?: string; blockId?: string } = {}): Card {
  return {
    id,
    front: front.trim(),
    back: back.trim(),
    ...link,
    createdAt: today,
    due: today,
    intervalDays: 0,
    ease: START_EASE,
    reps: 0,
    lapses: 0,
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Interval (days) the card would get with this grade. 0 means "again today". */
export function nextInterval(card: Card, grade: Grade): number {
  const { reps, intervalDays: interval, ease } = card;
  switch (grade) {
    case 'otra-vez':
      return 0;
    case 'dificil':
      return reps === 0 ? 1 : Math.max(interval + 1, Math.round(interval * 1.2));
    case 'bien':
      if (reps === 0) return 1;
      if (reps === 1) return 3;
      return Math.max(interval + 1, Math.round(interval * ease));
    case 'facil':
      return reps === 0 ? 3 : Math.max(interval + 1, Math.round(interval * ease * 1.3));
  }
}

export function review(card: Card, grade: Grade, today: IsoDate): Card {
  const interval = nextInterval(card, grade);
  let ease = card.ease;
  if (grade === 'otra-vez') ease -= 0.2;
  if (grade === 'dificil') ease -= 0.15;
  if (grade === 'facil') ease += 0.15;
  return {
    ...card,
    ease: round2(Math.max(MIN_EASE, ease)),
    intervalDays: interval,
    reps: grade === 'otra-vez' ? 0 : card.reps + 1,
    lapses: grade === 'otra-vez' ? card.lapses + 1 : card.lapses,
    due: addDays(today, interval),
    lastReviewed: today,
  };
}

export function isDue(card: Card, today: IsoDate): boolean {
  return card.due <= today;
}

export function dueCards(cards: readonly Card[], today: IsoDate): Card[] {
  return cards.filter((c) => isDue(c, today)).sort((a, b) => a.due.localeCompare(b.due) || a.createdAt.localeCompare(b.createdAt));
}

/** "hoy", "1 día", "3 días" */
export function intervalLabel(days: number): string {
  if (days === 0) return 'hoy';
  return days === 1 ? '1 día' : `${days} días`;
}
