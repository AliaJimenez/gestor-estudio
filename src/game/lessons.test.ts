import { transform } from 'sucrase';
import { CONTENT } from './content';
import { isRight, parsonsRight } from './grade';
import type { CodeChallenge, Exercise } from './types';

/* Every exercise must have exactly one right answer, and every code challenge must be solvable. */

const unique = (xs: string[]) => new Set(xs).size === xs.length;

/** Runs the challenge tests in this process (in the app they run in a Worker). */
function runTests(ch: CodeChallenge, source: string): (true | string)[] {
  const js = transform(source, { transforms: ['typescript'] }).code;
  const body = `${js}\nreturn [${ch.tests.map((t) => `(() => { try { return (function () { ${t.run} })(); } catch (e) { return 'Error: ' + e.message; } })()`).join(',')}];`;
  return new Function(body)() as (true | string)[];
}

function checkExercise(ex: Exercise, where: string) {
  expect(ex.q.trim(), where).not.toBe('');
  expect(ex.why.trim().length, `${where}: explanation`).toBeGreaterThan(10);
  switch (ex.t) {
    case 'mc':
      expect(unique(ex.opts), `${where}: options`).toBe(true);
      expect(ex.a, where).toBeGreaterThanOrEqual(0);
      expect(ex.a, where).toBeLessThan(ex.opts.length);
      expect(isRight(ex, ex.a)).toBe(true);
      break;
    case 'tf':
      expect(typeof ex.a, where).toBe('boolean');
      expect(ex.statement.trim(), where).not.toBe('');
      break;
    case 'chips':
      expect(unique(ex.opts), `${where}: chips`).toBe(true);
      expect(ex.opts, where).toContain(ex.a);
      expect(ex.code, where).toHaveLength(2);
      break;
    case 'match':
      expect(ex.pairs.length, where).toBeGreaterThanOrEqual(3);
      expect(unique(ex.pairs.map((p) => p[0])), `${where}: left side`).toBe(true);
      expect(unique(ex.pairs.map((p) => p[1])), `${where}: right side`).toBe(true);
      break;
    case 'bug':
      expect(ex.a, where).toBeGreaterThanOrEqual(0);
      expect(ex.a, where).toBeLessThan(ex.lines.length);
      break;
    case 'order':
      expect(ex.items.length, where).toBeGreaterThanOrEqual(3);
      expect(unique(ex.items), `${where}: items`).toBe(true);
      expect(isRight(ex, ex.items)).toBe(true);
      break;
    case 'en':
      expect(ex.extra.every((w) => !ex.words.includes(w)), `${where}: distractors`).toBe(true);
      expect(isRight(ex, ex.words)).toBe(true);
      break;
  }
}

describe('lessons', () => {
  it('every unit has lessons with at least two levels', () => {
    expect(CONTENT).toHaveLength(14);
    for (const c of CONTENT) {
      expect(c.lessons.unit).toBe(c.unit.id);
      expect(c.lessons.levels.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('level ids are unique within each unit', () => {
    for (const c of CONTENT) expect(unique(c.lessons.levels.map((l) => l.id)), c.unit.id).toBe(true);
  });

  it('every exercise has one clear right answer', () => {
    for (const c of CONTENT)
      for (const level of c.lessons.levels) {
        expect(level.exercises.length, level.id).toBeGreaterThanOrEqual(6);
        level.exercises.forEach((ex, i) => checkExercise(ex, `${c.unit.id}/${level.id}#${i + 1}`));
      }
  });

  it('every level mixes several kinds of exercise and practices English', () => {
    for (const c of CONTENT)
      for (const level of c.lessons.levels) {
        expect(new Set(level.exercises.map((e) => e.t)).size, level.id).toBeGreaterThanOrEqual(5);
        expect(level.exercises.some((e) => e.t === 'en'), level.id).toBe(true);
      }
  });

  it('code challenges: the solution passes every test and rule, the starter does not', () => {
    for (const c of CONTENT) {
      const ch = c.lessons.challenge;
      if (ch.kind !== 'code') continue;
      expect(runTests(ch, ch.solution), `${c.unit.id} solution`).toEqual(ch.tests.map(() => true));
      for (const rule of ch.rules ?? []) expect(new RegExp(rule.pattern).test(ch.solution), `${c.unit.id}: ${rule.name}`).toBe(true);
      expect(runTests(ch, ch.starter).every((r) => r === true), `${c.unit.id} starter`).toBe(false);
    }
  });

  it('parsons challenges: the right order passes and distractors are not real lines', () => {
    for (const c of CONTENT) {
      const ch = c.lessons.challenge;
      if (ch.kind !== 'parsons') continue;
      expect(parsonsRight(ch, ch.lines), c.unit.id).toBe(true);
      expect(parsonsRight(ch, [...ch.lines].reverse()), c.unit.id).toBe(false);
      for (const d of ch.distractors) expect(ch.lines.map((l) => l.trim()), c.unit.id).not.toContain(d.trim());
    }
  });
});
