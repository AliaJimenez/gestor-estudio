import { describe, expect, it } from 'vitest';
import { PLAN } from '../data/plan';
import {
  buildClosure,
  canStartClosure,
  checkClosure,
  closureTopics,
  emptyDraft,
  guideQuestions,
  reinforcementBlock,
  suggestedCards,
  weakTopics,
  type ClosureDraft,
} from './closure';
import type { DayLog } from './dayLog';
import { dayStatus, jornadaOf } from './jornada';
import { errorToCard, filterErrors, weeklySummary, type ErrorEntry } from './journal';
import { addReinforcement, blocksOf, initialModel, initialPlacements } from './reschedule';

const day1 = PLAN[0];
const topics = closureTopics(day1.blocks);
const allRated = Object.fromEntries(topics.map((t) => [t.blockId, 4]));
const draft = (partial: Partial<ClosureDraft>): ClosureDraft => ({
  ...emptyDraft(day1.blocks),
  ratings: allRated,
  energy: 3,
  ...partial,
});
const allDone: DayLog = {
  actualStart: 540,
  compressBreaks: false,
  events: day1.blocks.map((b) => ({ kind: 'blockDone' as const, blockId: b.id, at: 900 })),
};

describe('guide questions', () => {
  it('generates 3 to 5 questions from the blocks', () => {
    const q = guideQuestions(day1.blocks);
    expect(q).toHaveLength(5);
    expect(q[0]).toContain('«TypeScript base»');
    expect(q[0]).toContain('Everyday Types');
    expect(guideQuestions(PLAN[3].blocks)).toHaveLength(3); // half day: 2 blocks
  });
});

describe('closure validation', () => {
  it('cannot close with nothing', () => {
    const check = checkClosure(draft({}), topics);
    expect(check.canClose).toBe(false);
    expect(check.missing[0]).toContain('llevas 0');
  });

  it('299 characters are not enough; 300 are', () => {
    expect(checkClosure(draft({ text: 'a'.repeat(299) }), topics).canClose).toBe(false);
    expect(checkClosure(draft({ text: 'a'.repeat(300) }), topics).textOk).toBe(true);
    expect(checkClosure(draft({ text: `  ${'a'.repeat(298)}  ` }), topics).textOk).toBe(false); // spaces do not count
  });

  it('recordings count when they add up to 90 seconds', () => {
    expect(checkClosure(draft({ recordings: [{ id: 'a', durationSec: 89 }] }), topics).audioOk).toBe(false);
    const two = draft({ recordings: [{ id: 'a', durationSec: 50 }, { id: 'b', durationSec: 40 }] });
    expect(checkClosure(two, topics)).toMatchObject({ audioOk: true, canClose: true });
  });

  it('one drawn page is enough; empty pages are not', () => {
    expect(checkClosure(draft({ pages: [{ id: 'p1', hasStrokes: false }] }), topics).drawingOk).toBe(false);
    expect(checkClosure(draft({ pages: [{ id: 'p1', hasStrokes: true }] }), topics).canClose).toBe(true);
  });

  it('also needs every topic rated and the energy', () => {
    const answered = { text: 'a'.repeat(300) };
    expect(checkClosure(draft({ ...answered, ratings: {} }), topics).canClose).toBe(false);
    expect(checkClosure(draft({ ...answered, energy: undefined }), topics).canClose).toBe(false);
  });

  it('buildClosure refuses an incomplete draft', () => {
    expect(buildClosure('d01', draft({}), topics, 'now')).toBeUndefined();
    const closure = buildClosure('d01', draft({ text: 'a'.repeat(300), pages: [{ id: 'p1', hasStrokes: false }] }), topics, 'now');
    expect(closure).toMatchObject({ dayId: 'd01', energy: 3, pageIds: [] });
  });
});

describe('completing a day', () => {
  const j = jornadaOf(initialPlacements(), 'd01')!;

  it('the closure is available only when every block is done', () => {
    expect(canStartClosure(day1.blocks, undefined)).toBe(false);
    expect(canStartClosure(day1.blocks, allDone)).toBe(true);
  });

  it('a day is "completado" only after the closure', () => {
    expect(dayStatus(j, allDone, '2026-12-11')).toBe('pendiente-validar');
    expect(dayStatus(j, { ...allDone, closedAt: '2026-12-11T21:00:00Z' }, '2026-12-11')).toBe('completado');
  });
});

describe('weak topics', () => {
  const ratings = { ...allRated, 'd01-b1': 2, 'd01-b3': 1 };
  const closure = buildClosure('d01', draft({ text: 'a'.repeat(300), ratings }), topics, 'now')!;
  const weak = weakTopics(closure);

  it('ratings of 1 or 2 suggest cards', () => {
    expect(weak.map((w) => w.blockId)).toEqual(['d01-b1', 'd01-b3']);
    expect(suggestedCards('d01', weak, day1.blocks)[0]).toEqual({
      front: 'Explica sin mirar: TypeScript base',
      back: day1.blocks[0].description,
      dayId: 'd01',
      blockId: 'd01-b1',
    });
  });

  it('and add one 10-minute reinforcement block at the start of the next study day', () => {
    const block = reinforcementBlock('d01', weak)!;
    expect(block).toMatchObject({ durationMin: 10, type: 'repaso', title: 'Refuerzo: TypeScript base, Repo scraping-lab' });
    const model = addReinforcement(initialModel(), 'd01', block, '2026-12-14', 'now');
    expect(blocksOf(model.placements, 'd02')[0]).toEqual(block);
    // Closing again replaces it instead of adding a second one.
    const again = addReinforcement(model, 'd01', block, '2026-12-14', 'now');
    expect(blocksOf(again.placements, 'd02').filter((b) => b.id === block.id)).toHaveLength(1);
  });

  it('no weak topics, no reinforcement', () => {
    expect(reinforcementBlock('d01', [])).toBeUndefined();
  });
});

describe('error log and weekly summary', () => {
  const errors: ErrorEntry[] = [
    { id: '1', date: '2026-12-14', topic: 'TypeScript', whatFailed: 'Object is possibly undefined', cause: 'Falta narrowing', fix: 'Comprobar antes de usar' },
    { id: '2', date: '2026-12-21', topic: 'React', whatFailed: 'Bucle infinito en useEffect', cause: 'Dependencia que cambia en cada render', fix: 'useMemo' },
    { id: '3', date: '2026-12-15', topic: 'TypeScript', whatFailed: 'any implícito', cause: 'strict', fix: 'Tipar el parámetro' },
  ];

  it('turns an error into a card and filters by topic', () => {
    expect(errorToCard(errors[0]).back).toBe('Causa: Falta narrowing\nArreglo: Comprobar antes de usar');
    expect(filterErrors(errors, 'TypeScript').map((e) => e.id)).toEqual(['3', '1']); // newest first
  });

  it('summarizes a week: hours, energy, weak topics and error topics', () => {
    const logs = { d01: { ...allDone, events: [...allDone.events.slice(0, 1)] } }; // Teoría done at 15:00
    const closure = buildClosure('d01', draft({ text: 'a'.repeat(300), energy: 4, ratings: { ...allRated, 'd01-b2': 2 } }), topics, 'now')!;
    const s = weeklySummary('2026-12-14', initialPlacements(), logs, { d01: closure }, errors);
    expect(s.realMinutes).toBe(360);
    expect(s.averageEnergy).toBe(4);
    expect(s.weakTopics[0]).toEqual({ title: 'Total TypeScript 1–9', rating: 2 });
    expect(s.errorTopics).toEqual([{ topic: 'TypeScript', count: 2 }]);
  });
});
