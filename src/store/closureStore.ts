import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Block } from '../data/types';
import { emptyDraft, type Closure, type ClosureDraft } from '../domain/closure';

/*
 * Day closures. The draft is saved as you type, so leaving the screen loses nothing.
 * Audio and handwritten pages live in IndexedDB; here we only keep their ids.
 */

interface ClosureState {
  drafts: Record<string, ClosureDraft>;
  closures: Record<string, Closure>;
  ensureDraft: (dayId: string, blocks: readonly Block[]) => void;
  updateDraft: (dayId: string, changes: Partial<ClosureDraft>) => void;
  saveClosure: (closure: Closure) => void;
}

export const useClosureStore = create<ClosureState>()(
  persist(
    (set, get) => ({
      drafts: {},
      closures: {},
      ensureDraft: (dayId, blocks) => {
        if (get().drafts[dayId]) return;
        const draft = { ...emptyDraft(blocks), pages: [{ id: `${dayId}-p1`, hasStrokes: false }] };
        set({ drafts: { ...get().drafts, [dayId]: draft } });
      },
      updateDraft: (dayId, changes) => {
        const current = get().drafts[dayId];
        if (current) set({ drafts: { ...get().drafts, [dayId]: { ...current, ...changes } } });
      },
      saveClosure: (closure) => set({ closures: { ...get().closures, [closure.dayId]: closure } }),
    }),
    { name: 'gestor-estudio:closures', version: 1 },
  ),
);
