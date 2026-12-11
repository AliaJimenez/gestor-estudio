import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/*
 * Per-block study aids: the ticked "Cómo estudiarlo" steps and free-text notes.
 * Keyed by block id. These are not activity signals for the lost-day check.
 */

interface StudyState {
  /** blockId -> indexes of ticked steps */
  steps: Record<string, number[]>;
  /** blockId -> notes */
  notes: Record<string, string>;
  toggleStep: (blockId: string, index: number) => void;
  setNotes: (blockId: string, text: string) => void;
}

export const useStudyStore = create<StudyState>()(
  persist(
    (set) => ({
      steps: {},
      notes: {},
      toggleStep: (blockId, index) =>
        set((s) => {
          const current = s.steps[blockId] ?? [];
          const next = current.includes(index) ? current.filter((i) => i !== index) : [...current, index];
          return { steps: { ...s.steps, [blockId]: next } };
        }),
      setNotes: (blockId, text) => set((s) => ({ notes: { ...s.notes, [blockId]: text } })),
    }),
    { name: 'gestor-estudio:study', version: 1 },
  ),
);
