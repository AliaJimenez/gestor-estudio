import { describe, expect, it } from 'vitest';
import { DEFAULT_QUESTIONS } from '../data/questionBank';
import { formatSeconds, fullSession, mockProgress, pickQuestion, rubricAverage, type MockAttempt } from './mock';

/** Deterministic "random" numbers for tests. */
function seq(...values: number[]) {
  let i = 0;
  return () => values[i++ % values.length];
}

describe('question bank', () => {
  it('has 20 technical questions, behavioral ones and 8 in English, with unique ids', () => {
    const count = (c: string) => DEFAULT_QUESTIONS.filter((q) => q.category === c).length;
    expect(count('tecnica')).toBe(20);
    expect(count('comportamiento')).toBeGreaterThanOrEqual(6);
    expect(count('ingles')).toBe(8);
    expect(new Set(DEFAULT_QUESTIONS.map((q) => q.id)).size).toBe(DEFAULT_QUESTIONS.length);
  });
});

describe('pickQuestion', () => {
  it('picks from the chosen category and avoids recent questions', () => {
    const q = pickQuestion(DEFAULT_QUESTIONS, 'ingles', ['eng-01'], seq(0));
    expect(q?.id).toBe('eng-02');
  });

  it('falls back to the whole category when everything was answered recently', () => {
    const english = DEFAULT_QUESTIONS.filter((q) => q.category === 'ingles').map((q) => q.id);
    expect(pickQuestion(DEFAULT_QUESTIONS, 'ingles', english, seq(0))?.id).toBe('eng-01');
  });

  it('returns nothing for an empty bank', () => {
    expect(pickQuestion([], 'todas', [])).toBeUndefined();
  });
});

describe('fullSession', () => {
  it('builds 8 different questions shaped like an interview', () => {
    const session = fullSession(DEFAULT_QUESTIONS, seq(0.1, 0.5, 0.9, 0.3));
    expect(session).toHaveLength(8);
    expect(new Set(session.map((q) => q.id)).size).toBe(8);
    expect(session.map((q) => q.category)).toEqual([
      'comportamiento', 'tecnica', 'tecnica', 'tecnica', 'tecnica', 'comportamiento', 'ingles', 'ingles',
    ]);
  });

  it('fills missing categories from the rest of the bank', () => {
    const onlyTech = DEFAULT_QUESTIONS.filter((q) => q.category === 'tecnica');
    expect(fullSession(onlyTech, seq(0))).toHaveLength(8);
  });
});

describe('rubric and progress', () => {
  const attempt = (at: string, score: number): MockAttempt => ({
    id: at,
    questionId: 'tec-01',
    questionText: '…',
    category: 'tecnica',
    at,
    durationSec: 90,
    rubric: { claridad: score, estructura: score, ejemplo: score, tiempo: score },
  });

  it('averages the four criteria', () => {
    expect(rubricAverage({ claridad: 5, estructura: 4, ejemplo: 3, tiempo: 2 })).toBe(3.5);
  });

  it('compares the first five answers with the last five', () => {
    const attempts = Array.from({ length: 10 }, (_, i) => attempt(`2026-12-${String(11 + i).padStart(2, '0')}T10:00:00Z`, i < 5 ? 2 : 4));
    const p = mockProgress(attempts);
    expect(p.count).toBe(10);
    expect(p.first?.claridad).toBe(2);
    expect(p.recent?.claridad).toBe(4);
  });

  it('formats time left and overtime', () => {
    expect(formatSeconds(90)).toBe('1:30');
    expect(formatSeconds(-12)).toBe('+0:12');
  });
});
