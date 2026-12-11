import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ErrorEntry } from '../domain/journal';

/* Error log and the final preparation checklist. */

interface JournalState {
  errors: ErrorEntry[];
  checklist: Record<string, boolean>;
  addError: (entry: Omit<ErrorEntry, 'id'>) => void;
  removeError: (id: string) => void;
  toggleCheck: (id: string) => void;
}

export const useJournalStore = create<JournalState>()(
  persist(
    (set, get) => ({
      errors: [],
      checklist: {},
      addError: (entry) => set({ errors: [...get().errors, { ...entry, id: crypto.randomUUID() }] }),
      removeError: (id) => set({ errors: get().errors.filter((e) => e.id !== id) }),
      toggleCheck: (id) => set({ checklist: { ...get().checklist, [id]: !get().checklist[id] } }),
    }),
    { name: 'gestor-estudio:journal', version: 1 },
  ),
);
