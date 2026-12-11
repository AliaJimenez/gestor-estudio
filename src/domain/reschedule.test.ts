import { describe, expect, it } from 'vitest';
import { PLAN } from '../data/plan';
import type { DayLog } from './dayLog';
import {
  applyMerge,
  blocksOf,
  cascadeFrom,
  computeMargin,
  freeStudyDates,
  initialModel,
  mergeProposals,
  moveDay,
  moveRecovery,
  reconcile,
  undoLast,
  type CalendarModel,
} from './reschedule';

/*
 * Baseline (plan starts Mon Dec 14):
 *   Día 1 Dec 14 · Día 2 Dec 15 · Día 3 Dec 16 (half day: Teoría only) · Día 4 Dec 17 (+ rest of Día 3)
 *   Día 5 Dec 18 · Días 6–8 Dec 21–23 · Días 9–11 Dec 28–30 · Día 12 Jan 3 · Días 13-14 Jan 4 · Día 15 Jan 5
 *   Deadline Jan 6 -> one spare study day.
 */

const NOW = '2026-12-15T13:00:00.000Z';
const NO_LOGS: Record<string, DayLog> = {};

const dateOf = (m: CalendarModel, dayId: string) => m.placements[dayId].date;
const dates = (m: CalendarModel) => Object.fromEntries(Object.entries(m.placements).map(([id, p]) => [id, p.date]));
const types = (m: CalendarModel, dayId: string) => blocksOf(m.placements, dayId).map((b) => b.type);

describe('initial plan from Monday Dec 14', () => {
  const model = initialModel();

  it('places every jornada on its original date', () => {
    expect(dateOf(model, 'd01')).toBe('2026-12-14');
    expect(dateOf(model, 'd14')).toBe('2027-01-05');
  });

  it('splits Día 3 on the half day of Dec 16: Teoría there, the rest at the start of Día 4', () => {
    expect(types(model, 'd03')).toEqual(['teoria']);
    expect(types(model, 'd04')).toEqual(['practica', 'proyecto', 'repaso', 'teoria', 'practica']);
    expect(blocksOf(model.placements, 'd04')[0].id).toBe('d03-b2~cap');
  });

  it('has a margin of one study day before the Jan 6 deadline', () => {
    expect(computeMargin(model, NO_LOGS, '2026-12-14')).toEqual({ studyDaysLeft: 15, jornadasLeft: 14, margin: 1 });
    // Before the plan starts, Friday Dec 11 is not counted.
    expect(computeMargin(model, NO_LOGS, '2026-12-11')).toEqual({ studyDaysLeft: 15, jornadasLeft: 14, margin: 1 });
    expect(freeStudyDates(model, '2026-12-14', '2027-01-06')).toEqual(['2027-01-06']);
  });
});

describe('lost day: Monday Dec 14 with no activity', () => {
  const after = reconcile(initialModel(), NO_LOGS, '2026-12-15', NOW);

  it('moves jornada 1 to Tuesday 15 and shifts all the others one study day', () => {
    expect(dateOf(after, 'd01')).toBe('2026-12-15');
    expect(dateOf(after, 'd02')).toBe('2026-12-16');
    expect(dateOf(after, 'd03')).toBe('2026-12-17');
    expect(dateOf(after, 'd08')).toBe('2026-12-28'); // skips Christmas and the weekend
    expect(dateOf(after, 'd11')).toBe('2027-01-03'); // skips Dec 31, Jan 1 and Jan 2
    expect(dateOf(after, 'd14')).toBe('2027-01-06');
    expect(after.pending).toBeNull();
  });

  it('keeps the original dates untouched (they live in the plan)', () => {
    expect(PLAN[0].originalDate).toBe('2026-12-14');
  });

  it('leaves a visible notice with the right message', () => {
    expect(after.changes).toHaveLength(1);
    const change = after.changes[0];
    expect(change.message).toBe('Moví tu Día 1 del lun 14 dic al mar 15 dic porque no registraste actividad.');
    expect(change.seen).toBe(false);
    expect(change.details[0]).toBe('Las 13 jornadas siguientes se corrieron un día de estudio.');
  });

  it('splits the full jornada that now lands on the half day (Día 2 on Dec 16)', () => {
    expect(types(after, 'd02')).toEqual(['teoria']);
    expect(types(after, 'd03')).toEqual(['practica', 'proyecto', 'repaso', 'teoria']);
    expect(after.changes[0].needsReview).toBe(true);
    expect(after.changes[0].details.some((d) => d.includes('capacidad reducida (mié 16 dic)'))).toBe(true);
  });

  it('does not move anything again when reopened the same day', () => {
    const again = reconcile(after, NO_LOGS, '2026-12-15', NOW);
    expect(dates(again)).toEqual(dates(after));
    expect(again.changes).toHaveLength(1);
  });

  it('can be undone, and the undone day is not moved again', () => {
    const undone = undoLast(after);
    expect(dateOf(undone, 'd01')).toBe('2026-12-14');
    expect(dateOf(undone, 'd14')).toBe('2027-01-05');
    expect(blocksOf(undone.placements, 'd02')).toHaveLength(4);
    expect(undone.changes[0].undone).toBe(true);
    const reopened = reconcile(undone, NO_LOGS, '2026-12-16', NOW);
    expect(dateOf(reopened, 'd01')).toBe('2026-12-14');
  });
});

describe('days with activity', () => {
  it('does not move a jornada that was started; unfinished blocks become recovery', () => {
    const logs: Record<string, DayLog> = {
      d01: { actualStart: 540, compressBreaks: false, events: [{ kind: 'blockDone', blockId: 'd01-b1', at: 660 }] },
    };
    const after = reconcile(initialModel(), logs, '2026-12-15', NOW);
    expect(dateOf(after, 'd01')).toBe('2026-12-14');
    expect(dateOf(after, 'd02')).toBe('2026-12-15');
    expect(blocksOf(after.placements, 'd01').map((b) => b.id)).toEqual(['d01-b1']);
    expect(blocksOf(after.placements, 'd02').slice(0, 3).map((b) => b.id)).toEqual(['d01-b2~rec', 'd01-b3~rec', 'd01-b4~rec']);
    expect(after.changes[0]).toMatchObject({ kind: 'parcial', needsReview: true, recovery: { hostDayId: 'd02', fromDayId: 'd01' } });
  });

  it('recovery can go to another jornada instead', () => {
    const logs: Record<string, DayLog> = { d01: { actualStart: 540, compressBreaks: false, events: [] } };
    const after = reconcile(initialModel(), logs, '2026-12-15', NOW);
    const moved = moveRecovery(after, 'd02', 'd01', 'd05', NOW);
    expect(blocksOf(moved.placements, 'd02')).toHaveLength(4);
    expect(blocksOf(moved.placements, 'd05')).toHaveLength(8);
  });

  it('a day with every block done but not closed stays put (pending validation)', () => {
    const logs: Record<string, DayLog> = {
      d01: {
        actualStart: 540,
        compressBreaks: false,
        events: ['d01-b1', 'd01-b2', 'd01-b3', 'd01-b4'].map((blockId) => ({ kind: 'blockDone' as const, blockId, at: 600 })),
      },
    };
    const after = reconcile(initialModel(), logs, '2026-12-15', NOW);
    expect(dates(after)).toEqual(dates(initialModel()));
    expect(after.changes).toHaveLength(0);
  });
});

describe('reopening the app several days later', () => {
  it('never places a jornada in the past', () => {
    const after = reconcile(initialModel(), NO_LOGS, '2026-12-15', NOW);
    expect(after.changes.map((c) => c.kind)).toEqual(['perdido']);
    expect(after.lastProcessed).toBe('2026-12-14');
  });

  it('a second lost day uses up the margin and asks before passing the deadline', () => {
    const first = reconcile(initialModel(), NO_LOGS, '2026-12-15', NOW); // Día 1 -> Tue 15
    const second = reconcile(first, NO_LOGS, '2026-12-16', NOW); // lost again on the 15th
    expect(second.pending).toMatchObject({ date: '2026-12-15', dayId: 'd01', overflowDayIds: ['d14'], lastDate: '2027-01-07' });
    expect(dateOf(second, 'd01')).toBe('2026-12-15'); // not applied
  });

  it('processes every past day in order when the app was closed for days', () => {
    // Back on Wed 16 after missing Mon 14 and Tue 15: Día 15 would land on Jan 7.
    const after = reconcile(initialModel(), NO_LOGS, '2026-12-16', NOW);
    expect(after.pending).toMatchObject({ date: '2026-12-14', dayId: 'd01', lastDate: '2027-01-07' });
    expect(dateOf(after, 'd01')).toBe('2026-12-14');
    expect(after.lastProcessed).toBe('2026-12-13');
  });
});

describe('cascade over the Christmas days off', () => {
  it('jumps from Dec 23 to Dec 28, and from Dec 30 to Jan 3', () => {
    const result = cascadeFrom(initialModel(), 'd08');
    expect(result.moves.map((m) => `${m.dayId}:${m.to}`)).toEqual([
      'd08:2026-12-28',
      'd09:2026-12-29',
      'd10:2026-12-30',
      'd11:2027-01-03',
      'd12:2027-01-04',
      'd13:2027-01-05',
      'd14:2027-01-06',
    ]);
    expect(result.overflow).toEqual([]);
  });

  it('a free study day absorbs the shift (later jornadas do not move)', () => {
    const withGap = moveDay(initialModel(), 'd14', '2027-01-06', NOW); // leaves Jan 5 free
    const result = cascadeFrom(withGap, 'd12');
    expect(result.moves.map((m) => m.dayId)).toEqual(['d12', 'd13']);
  });
});

describe('deadline overflow and its three ways out', () => {
  const tight = { ...initialModel(), deadline: '2027-01-05' }; // no spare day
  const asked = reconcile(tight, NO_LOGS, '2026-12-15', NOW);

  it('asks before applying when the deadline would be passed', () => {
    expect(asked.pending?.overflowDayIds).toEqual(['d14']);
    expect(dateOf(asked, 'd01')).toBe('2026-12-14');
  });

  it('1) extra Saturdays absorb the shift', () => {
    const after = reconcile({ ...asked, rules: { extraSaturdays: true } }, NO_LOGS, '2026-12-15', NOW);
    expect(after.pending).toBeNull();
    expect(dateOf(after, 'd01')).toBe('2026-12-15');
    expect(dateOf(after, 'd05')).toBe('2026-12-19'); // Saturday Dec 19
    expect(dateOf(after, 'd06')).toBe('2026-12-21'); // not moved
  });

  it('2) merging proposes optional cloud content first and frees a day', () => {
    const proposals = mergeProposals(asked, NO_LOGS, '2026-12-15');
    expect(proposals[0]).toMatchObject({ intoDayId: 'd12', fromDayId: 'd13' });
    expect(proposals.every((p) => p.fromDayId !== 'd14' && p.intoDayId !== 'd14')).toBe(true);
    const merged = applyMerge(asked, proposals[0], NOW);
    expect(merged.placements.d13).toMatchObject({ date: null, mergedInto: 'd12' });
    const after = reconcile(merged, NO_LOGS, '2026-12-15', NOW);
    expect(after.pending).toBeNull();
    expect(dateOf(after, 'd14')).toBe('2027-01-05');
  });

  it('3) changing the deadline lets the cascade through', () => {
    const after = reconcile({ ...asked, deadline: '2027-01-06' }, NO_LOGS, '2026-12-15', NOW);
    expect(after.pending).toBeNull();
    expect(dateOf(after, 'd14')).toBe('2027-01-06');
  });

  it('"Mover igualmente" applies it once', () => {
    const after = reconcile(asked, NO_LOGS, '2026-12-15', NOW, { allowOverflow: true });
    expect(dateOf(after, 'd14')).toBe('2027-01-06');
    expect(after.changes[0].details.at(-1)).toContain('después de la fecha límite');
  });
});

describe('manual moves', () => {
  it('moves a single day to a free study date without touching others', () => {
    const model = initialModel();
    const moved = moveDay(model, 'd05', '2027-01-06', NOW);
    expect(dateOf(moved, 'd05')).toBe('2027-01-06');
    expect(dateOf(moved, 'd06')).toBe('2026-12-21');
    expect(moveDay(model, 'd05', '2026-12-15', NOW)).toBe(model); // occupied: refused
  });
});
