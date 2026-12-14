import { CONTENT } from './content';
import { isRight, parsonsRight, reviewCard, rightAnswerText, xpFor } from './grade';
import { nextStep, playerLevel, streak, unitPercent, unitSteps } from './progress';
import type { Exercise, ParsonsChallenge } from './types';

describe('grading', () => {
  it('checks each exercise type', () => {
    const mc: Exercise = { t: 'mc', q: 'q', why: 'w', opts: ['a', 'b'], a: 1 };
    expect(isRight(mc, 1)).toBe(true);
    expect(isRight(mc, 0)).toBe(false);
    const tf: Exercise = { t: 'tf', q: 'q', why: 'w', statement: 's', a: false };
    expect(isRight(tf, false)).toBe(true);
    expect(isRight(tf, true)).toBe(false);
    const order: Exercise = { t: 'order', q: 'q', why: 'w', items: ['1', '2', '3'] };
    expect(isRight(order, ['1', '2', '3'])).toBe(true);
    expect(isRight(order, ['2', '1', '3'])).toBe(false);
    const en: Exercise = { t: 'en', q: 'q', why: 'w', es: 'x', words: ['I', 'code'], extra: ['run'] };
    expect(isRight(en, ['I', 'code'])).toBe(true);
    expect(isRight(en, ['I', 'run'])).toBe(false);
    const match: Exercise = { t: 'match', q: 'q', why: 'w', pairs: [['a', '1'], ['b', '2'], ['c', '3']] };
    expect(isRight(match, 'matched')).toBe(true);
    expect(isRight(match, 'missed')).toBe(false);
  });

  it('shows the right answer and builds a review card', () => {
    const bug: Exercise = { t: 'bug', q: 'Toca el error', why: 'Falta await.', lines: ['a', '  b()'], a: 1 };
    expect(rightAnswerText(bug)).toBe('línea 2: b()');
    expect(reviewCard(bug)).toEqual({ front: 'Toca el error', back: 'línea 2: b()\n\nFalta await.' });
  });

  it('gives more XP with a combo, capped, and little for repeated misses', () => {
    expect(xpFor(1, false)).toBe(2);
    expect(xpFor(3, false)).toBe(4);
    expect(xpFor(20, false)).toBe(6);
    expect(xpFor(5, true)).toBe(1);
  });

  it('grades parsons ignoring indentation', () => {
    const ch: ParsonsChallenge = { kind: 'parsons', title: 't', story: 's', language: 'rust', lines: ['fn a() {', '    1', '}'], distractors: [], hint: 'h' };
    expect(parsonsRight(ch, ['fn a() {', '1', '}'])).toBe(true);
    expect(parsonsRight(ch, ['fn a() {', '}'])).toBe(false);
  });
});

describe('progress', () => {
  const ts = CONTENT[0];

  it('a unit starts with its episode and ends with its challenge, alternating stories and levels', () => {
    const steps = unitSteps(ts);
    expect(steps[0].kind).toBe('episode');
    expect(steps.at(-1)!.kind).toBe('challenge');
    const kinds = steps.map((s) => s.kind);
    expect(kinds.indexOf('level')).toBeGreaterThan(kinds.indexOf('story'));
    expect(kinds.filter((k) => k === 'story')).toHaveLength(ts.stories.length);
    expect(kinds.filter((k) => k === 'level')).toHaveLength(ts.lessons.levels.length);
  });

  it('finds the next step and the percent done', () => {
    const steps = unitSteps(ts);
    expect(nextStep(steps, {})).toBe(steps[0]);
    const done = { [steps[0].key]: 1, [steps[1].key]: 1 };
    expect(nextStep(steps, done)).toBe(steps[2]);
    expect(unitPercent(steps, done)).toBe(Math.round((2 / steps.length) * 100));
    expect(nextStep(steps, Object.fromEntries(steps.map((s) => [s.key, 1])))).toBeNull();
  });

  it('counts the streak of days with XP', () => {
    expect(streak({}, '2026-12-20')).toBe(0);
    expect(streak({ '2026-12-18': 5, '2026-12-19': 3, '2026-12-20': 1 }, '2026-12-20')).toBe(3);
    // Today has no XP yet: the streak from yesterday still counts.
    expect(streak({ '2026-12-18': 5, '2026-12-19': 3 }, '2026-12-20')).toBe(2);
    expect(streak({ '2026-12-17': 5, '2026-12-19': 3 }, '2026-12-20')).toBe(1);
    // Across a month boundary.
    expect(streak({ '2026-12-31': 1, '2027-01-01': 1 }, '2027-01-01')).toBe(2);
  });

  it('levels up with growing steps', () => {
    expect(playerLevel(0)).toEqual({ level: 1, into: 0, size: 50 });
    expect(playerLevel(50)).toEqual({ level: 2, into: 0, size: 75 });
    expect(playerLevel(130)).toEqual({ level: 3, into: 5, size: 100 });
  });
});
