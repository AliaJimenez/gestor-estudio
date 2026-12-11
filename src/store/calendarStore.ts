import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Block, IsoDate } from '../data/types';
import {
  addReinforcement,
  applyMerge,
  initialModel,
  markSeen,
  moveDay,
  moveRecovery,
  reconcile,
  undoLast,
  type CalendarModel,
  type MergeProposal,
} from '../domain/reschedule';
import { localDate } from '../domain/time';
import { useDayLogStore } from './dayLogStore';

/*
 * Where every jornada sits on the calendar, the change history and any pending decision.
 * The store is a thin shell: every action delegates to a pure function in domain/reschedule.ts.
 */

interface CalendarActions {
  /** Checks past days for lost/partial jornadas. Run on app open and at midnight. */
  sync: (options?: { allowOverflow?: boolean }) => void;
  undo: () => void;
  acknowledge: (changeId: string) => void;
  moveDay: (dayId: string, to: IsoDate) => void;
  moveRecovery: (hostDayId: string, fromDayId: string, toDayId: string) => void;
  // Ways out of a deadline overflow. Each one re-runs sync.
  enableExtraSaturdays: () => void;
  /** Settings switch. Jornadas already placed on a Saturday stay there. */
  setExtraSaturdays: (on: boolean) => void;
  merge: (proposal: MergeProposal) => void;
  setDeadline: (deadline: IsoDate) => void;
  forcePending: () => void;
  /** Adds the closure's reinforcement block to the next study day. */
  addReinforcement: (fromDayId: string, block: Block) => void;
}

export type CalendarState = CalendarModel & CalendarActions;

const nowIso = () => new Date().toISOString();

/** Keeps only the data part of the state (what the pure functions work on). */
function modelOf(s: CalendarState): CalendarModel {
  const { placements, rules, deadline, lastProcessed, changes, pending } = s;
  return { placements, rules, deadline, lastProcessed, changes, pending };
}

export const useCalendarStore = create<CalendarState>()(
  persist(
    (set, get) => {
      const sync = (options?: { allowOverflow?: boolean }) => {
        const logs = useDayLogStore.getState().logs;
        set(reconcile(modelOf(get()), logs, localDate(new Date()), nowIso(), options));
      };
      return {
        ...initialModel(),
        sync,
        undo: () => set(undoLast(modelOf(get()))),
        acknowledge: (changeId) => set(markSeen(modelOf(get()), changeId)),
        moveDay: (dayId, to) => set(moveDay(modelOf(get()), dayId, to, nowIso())),
        moveRecovery: (host, from, to) => set(moveRecovery(modelOf(get()), host, from, to, nowIso())),
        enableExtraSaturdays: () => {
          set({ rules: { ...get().rules, extraSaturdays: true } });
          sync();
        },
        setExtraSaturdays: (on) => {
          set({ rules: { ...get().rules, extraSaturdays: on } });
          sync();
        },
        merge: (proposal) => {
          set(applyMerge(modelOf(get()), proposal, nowIso()));
          sync();
        },
        setDeadline: (deadline) => {
          set({ deadline });
          sync();
        },
        forcePending: () => sync({ allowOverflow: true }),
        addReinforcement: (fromDayId, block) =>
          set(addReinforcement(modelOf(get()), fromDayId, block, localDate(new Date()), nowIso())),
      };
    },
    {
      name: 'gestor-estudio:calendar',
      version: 2,
      // Only data is saved; actions are recreated on load.
      partialize: (s) => modelOf(s),
      // v1 only stored the original dates, so it is safe to start fresh.
      migrate: () => initialModel(),
    },
  ),
);
