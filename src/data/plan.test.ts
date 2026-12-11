import { describe, expect, it } from 'vitest';
import { suggestedResourceMinutes } from '../domain/blocks';
import { DEFAULT_RULES, isStudyDate } from '../domain/calendar';
import { nextStudyDate } from '../domain/reschedule';
import { findBlock, PLAN } from './plan';

describe('plan data', () => {
  it('has 14 jornadas in date order', () => {
    expect(PLAN).toHaveLength(14);
    const dates = PLAN.map((d) => d.originalDate);
    expect([...dates].sort()).toEqual(dates);
    expect(dates[0]).toBe('2026-12-14');
    expect(dates.at(-1)).toBe('2027-01-05');
  });

  it('uses consecutive study days from Monday Dec 14, skipping days off', () => {
    let expected = PLAN[0].originalDate;
    for (const day of PLAN) {
      expect(day.originalDate).toBe(expected);
      expect(isStudyDate(day.originalDate)).toBe(true);
      expected = nextStudyDate(day.originalDate, DEFAULT_RULES);
    }
  });

  it('keeps resources in study order', () => {
    expect(PLAN[0].resources.map((r) => r.url)).toEqual([
      'https://www.typescriptlang.org/docs/handbook/typescript-in-5-minutes.html',
      'https://www.typescriptlang.org/docs/handbook/2/everyday-types.html',
      'https://www.youtube.com/watch?v=T7uaEZ3ZoZE',
      'https://www.totaltypescript.com/tutorials/beginners-typescript',
    ]);
  });

  it('gives every day, block and resource a unique id', () => {
    const ids = PLAN.flatMap((d) => [d.id, ...d.blocks.map((b) => b.id), ...d.resources.map((r) => r.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('has valid durations and readable resource titles', () => {
    for (const day of PLAN) {
      for (const block of day.blocks) {
        expect(block.durationMin).toBeGreaterThan(0);
        expect(block.breakAfterMin).toBeGreaterThanOrEqual(0);
      }
      for (const resource of day.resources) {
        expect(resource.title.length).toBeGreaterThan(3);
        expect(() => new URL(resource.url)).not.toThrow();
      }
    }
  });

  it('finds a block by ids', () => {
    expect(findBlock('d01', 'd01-b1')?.block.title).toBe('TypeScript base');
    expect(findBlock('d01', 'nope')).toBeUndefined();
  });

  it('suggests time per resource from the theory block', () => {
    expect(suggestedResourceMinutes(PLAN[0])).toBe(30); // 120 min / 4 resources
    expect(suggestedResourceMinutes(PLAN[8])).toBe(120); // one resource
  });
});
