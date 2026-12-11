import { describe, expect, it } from 'vitest';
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

const NOW = '2026-12-14T13:00:00.000Z';
const NO_LOGS: Record<string, DayLog> = {};

const dateOf = (m: CalendarModel, dayId: string) => m.placements[dayId].date;
const dates = (m: CalendarModel) => Object.fromEntries(Object.entries(m.placements).map(([id, p]) => [id, p.date]));

describe('lost day: Friday Dec 11 with no activity', () => {
  const after = reconcile(initialModel(), NO_LOGS, '2026-12-14', NOW);

  it('moves jornada 1 to Monday 14 and shifts all the others one study day', () => {
    expect(dateOf(after, 'd01')).toBe('2026-12-14');
    expect(dateOf(after, 'd02')).toBe('2026-12-15');
    expect(dateOf(after, 'd03')).toBe('2026-12-16');
    expect(dateOf(after, 'd04')).toBe('2026-12-17');
    expect(dateOf(after, 'd09')).toBe('2026-12-28'); // skips Christmas and the weekend
    expect(dateOf(after, 'd12')).toBe('2027-01-03'); // skips Dec 31, Jan 1 and Jan 2
    expect(dateOf(after, 'd14')).toBe('2027-01-05');
  });

  it('keeps the original dates untouched (they live in the plan)', async () => {
    const { PLAN } = await import('../data/plan');
    expect(PLAN[0].originalDate).toBe('2026-12-11');
  });

  it('leaves a visible notice with the right message', () => {
    expect(after.changes).toHaveLength(1);
    const change = after.changes[0];
    expect(change.message).toBe('Moví tu Día 1 del vie 11 dic al lun 14 dic porque no registraste actividad.');
    expect(change.seen).toBe(false);
    expect(change.details[0]).toBe('Las 13 jornadas siguientes se corrieron un día de estudio.');
  });

  it('splits the full jornada that lands on the half day of Dec 16', () => {
    // Día 3 (360 min) on Dec 16 (180 min): Teoría fits; the rest goes to Día 4.
    expect(blocksOf(after.placements, 'd03').map((b) => b.type)).toEqual(['teoria']);
    expect(blocksOf(after.placements, 'd04').map((b) => b.type)).toEqual([
      'practica', 'proyecto', 'repaso', // recovery from Día 3
      'teoria', 'practica', // Día 4's own blocks
    ]);
    expect(after.changes[0].needsReview).toBe(true);
    expect(after.changes[0].details.some((d) => d.includes('capacidad reducida'))).toBe(true);
  });

  it('does not move anything again when reopened the same day', () => {
    const again = reconcile(after, NO_LOGS, '2026-12-14', NOW);
    expect(dates(again)).toEqual(dates(after));
    expect(again.changes).toHaveLength(1);
  });

  it('can be undone, and the undone day is not moved again', () => {
    const undone = undoLast(after);
    expect(dateOf(undone, 'd01')).toBe('2026-12-11');
    expect(dateOf(undone, 'd14')).toBe('2027-01-04');
    expect(blocksOf(undone.placements, 'd03')).toHaveLength(4);
    expect(undone.changes[0].undone).toBe(true);
    const reopened = reconcile(undone, NO_LOGS, '2026-12-15', NOW);
    expect(dateOf(reopened, 'd01')).toBe('2026-12-11');
  });
});

describe('days with activity', () => {
  it('does not move a jornada that was started; unfinished blocks become recovery', () => {
    const logs: Record<string, DayLog> = {
      d01: {
        actualStart: 540,
        compressBreaks: false,
        events: [{ kind: 'blockDone', blockId: 'd01-b1', at: 660 }],
      },
    };
    const after = reconcile(initialModel(), logs, '2026-12-14', NOW);
    expect(dateOf(after, 'd01')).toBe('2026-12-11');
    expect(dateOf(after, 'd02')).toBe('2026-12-14');
    expect(blocksOf(after.placements, 'd01').map((b) => b.id)).toEqual(['d01-b1']);
    expect(blocksOf(after.placements, 'd02').slice(0, 3).map((b) => b.id)).toEqual([
      'd01-b2~rec', 'd01-b3~rec', 'd01-b4~rec',
    ]);
    expect(after.changes[0].kind).toBe('parcial');
    expect(after.changes[0].needsReview).toBe(true);
  });

  it('recovery can go to another jornada instead', () => {
    const logs: Record<string, DayLog> = { d01: { actualStart: 540, compressBreaks: false, events: [] } };
    const after = reconcile(initialModel(), logs, '2026-12-14', NOW);
    const moved = moveRecovery(after, 'd02', 'd01', 'd03', NOW);
    expect(blocksOf(moved.placements, 'd02')).toHaveLength(4);
    expect(blocksOf(moved.placements, 'd03')).toHaveLength(8);
  });

  it('a day with every block done but not closed stays put (pending validation)', () => {
    const logs: Record<string, DayLog> = {
      d01: {
        actualStart: 540,
        compressBreaks: false,
        events: ['d01-b1', 'd01-b2', 'd01-b3', 'd01-b4'].map((blockId) => ({ kind: 'blockDone' as const, blockId, at: 600 })),
      },
    };
    const after = reconcile(initialModel(), logs, '2026-12-14', NOW);
    expect(dates(after)).toEqual(dates(initialModel()));
    expect(after.changes).toHaveLength(0);
  });
});

describe('reopening the app several days later', () => {
  it('processes every past day and never places a jornada in the past', () => {
    // Away on Fri 11 and Mon 14, back on Tue 15: Día 1 lands directly on the 15th.
    const after = reconcile(initialModel(), NO_LOGS, '2026-12-15', NOW);
    expect(dateOf(after, 'd01')).toBe('2026-12-15');
    expect(dateOf(after, 'd02')).toBe('2026-12-16');
    expect(dateOf(after, 'd14')).toBe('2027-01-06');
    expect(after.changes.map((c) => c.kind)).toEqual(['perdido']);
    expect(after.changes[0].message).toContain('al mar 15 dic');
    expect(after.lastProcessed).toBe('2026-12-14');
  });

  it('processes lost days one after another when each is found on its own day', () => {
    const day1 = reconcile(initialModel(), NO_LOGS, '2026-12-14', NOW); // Día 1 -> Mon 14
    const day2 = reconcile(day1, NO_LOGS, '2026-12-15', NOW); // lost again on the 14th -> Tue 15
    expect(dateOf(day2, 'd01')).toBe('2026-12-15');
    expect(day2.changes).toHaveLength(2);
  });

  it('stops and asks when a cascade would pass the deadline', () => {
    // Back on Wed 16 after three study days away: margin was 2, so Día 15 would land on Jan 7.
    const after = reconcile(initialModel(), NO_LOGS, '2026-12-16', NOW);
    expect(after.pending).toMatchObject({ date: '2026-12-11', dayId: 'd01', overflowDayIds: ['d14'], lastDate: '2027-01-07' });
    expect(dateOf(after, 'd01')).toBe('2026-12-11'); // nothing applied
    expect(after.lastProcessed).toBe('2026-12-10');
  });
});

describe('cascade over the Christmas days off', () => {
  it('jumps from Dec 23 to Dec 28, and from Dec 30 to Jan 3', () => {
    const result = cascadeFrom(initialModel(), 'd09');
    expect(result.moves.map((m) => `${m.dayId}:${m.to}`)).toEqual([
      'd09:2026-12-28',
      'd10:2026-12-29',
      'd11:2026-12-30',
      'd12:2027-01-03',
      'd13:2027-01-04',
      'd14:2027-01-05',
    ]);
    expect(result.overflow).toEqual([]);
  });

  it('a free study day absorbs the shift (later jornadas do not move)', () => {
    const model = initialModel();
    const withGap = moveDay(model, 'd14', '2027-01-06', NOW); // leaves Jan 4 and Jan 5 free
    const result = cascadeFrom(withGap, 'd12');
    expect(result.moves.map((m) => m.dayId)).toEqual(['d12', 'd13']);
    expect(withGap.placements.d14.date).toBe('2027-01-06');
  });
});

describe('deadline overflow and its three ways out', () => {
  const tight = { ...initialModel(), deadline: '2027-01-04' };

  it('asks before applying when the deadline would be passed', () => {
    const after = reconcile(tight, NO_LOGS, '2026-12-14', NOW);
    expect(after.pending?.overflowDayIds).toEqual(['d14']);
    expect(dateOf(after, 'd01')).toBe('2026-12-11');
  });

  it('1) extra Saturdays absorb the shift', () => {
    const asked = reconcile(tight, NO_LOGS, '2026-12-14', NOW);
    const withSaturdays = { ...asked, rules: { extraSaturdays: true } };
    const after = reconcile(withSaturdays, NO_LOGS, '2026-12-14', NOW);
    expect(after.pending).toBeNull();
    expect(dateOf(after, 'd01')).toBe('2026-12-14');
    expect(dateOf(after, 'd06')).toBe('2026-12-19'); // Saturday Dec 19 absorbs the shift
    expect(dateOf(after, 'd07')).toBe('2026-12-21'); // not moved
  });

  it('2) merging proposes optional cloud content first and frees a day', () => {
    const asked = reconcile(tight, NO_LOGS, '2026-12-14', NOW);
    const proposals = mergeProposals(asked, NO_LOGS, '2026-12-14');
    expect(proposals[0]).toMatchObject({ intoDayId: 'd12', fromDayId: 'd13' });
    expect(proposals.every((p) => p.fromDayId !== 'd14' && p.intoDayId !== 'd14')).toBe(true);
    const merged = applyMerge(asked, proposals[0], NOW);
    expect(merged.placements.d13).toMatchObject({ date: null, mergedInto: 'd12' });
    const after = reconcile(merged, NO_LOGS, '2026-12-14', NOW);
    expect(after.pending).toBeNull();
    expect(dateOf(after, 'd14')).toBe('2027-01-04');
  });

  it('3) changing the deadline lets the cascade through', () => {
    const asked = reconcile(tight, NO_LOGS, '2026-12-14', NOW);
    const after = reconcile({ ...asked, deadline: '2027-01-06' }, NO_LOGS, '2026-12-14', NOW);
    expect(after.pending).toBeNull();
    expect(dateOf(after, 'd14')).toBe('2027-01-05');
  });

  it('"Mover igualmente" applies it once', () => {
    const asked = reconcile(tight, NO_LOGS, '2026-12-14', NOW);
    const after = reconcile(asked, NO_LOGS, '2026-12-14', NOW, { allowOverflow: true });
    expect(dateOf(after, 'd14')).toBe('2027-01-05');
    expect(after.changes[0].details.at(-1)).toContain('después de la fecha límite');
  });
});

describe('margin and manual moves', () => {
  it('with the Jan 6 deadline there are 16 study days for 14 jornadas', () => {
    expect(computeMargin(initialModel(), NO_LOGS, '2026-12-11')).toEqual({
      studyDaysLeft: 16,
      jornadasLeft: 14,
      margin: 2,
    });
  });

  it('lists free study dates and moves a single day without touching others', () => {
    const model = initialModel();
    expect(freeStudyDates(model, '2026-12-11', '2027-01-06')).toEqual(['2027-01-05', '2027-01-06']);
    const moved = moveDay(model, 'd03', '2027-01-05', NOW);
    expect(dateOf(moved, 'd03')).toBe('2027-01-05');
    expect(dateOf(moved, 'd04')).toBe('2026-12-16');
    expect(moveDay(model, 'd03', '2026-12-14', NOW)).toBe(model); // occupied: refused
  });
});
