import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_QUESTIONS, type Question, type QuestionCategory } from '../data/questionBank';
import type { MockAttempt } from '../domain/mock';
import { deleteBlob } from '../storage/idb';

/* Editable question bank and the history of mock-interview answers (audio lives in IndexedDB). */

interface MockState {
  questions: Question[];
  attempts: MockAttempt[];
  addQuestion: (category: QuestionCategory, text: string) => void;
  updateQuestion: (id: string, changes: Pick<Question, 'category' | 'text'>) => void;
  removeQuestion: (id: string) => void;
  restoreDefaults: () => void;
  saveAttempt: (attempt: MockAttempt) => void;
  removeAttempt: (id: string) => void;
}

export const useMockStore = create<MockState>()(
  persist(
    (set, get) => ({
      questions: [...DEFAULT_QUESTIONS],
      attempts: [],
      addQuestion: (category, text) =>
        set({ questions: [...get().questions, { id: `user-${crypto.randomUUID()}`, category, text: text.trim() }] }),
      updateQuestion: (id, changes) =>
        set({ questions: get().questions.map((q) => (q.id === id ? { ...q, ...changes, text: changes.text.trim() } : q)) }),
      removeQuestion: (id) => set({ questions: get().questions.filter((q) => q.id !== id) }),
      /** Brings back missing or edited default questions; questions you added are kept. */
      restoreDefaults: () => {
        const own = get().questions.filter((q) => q.id.startsWith('user-'));
        set({ questions: [...DEFAULT_QUESTIONS, ...own] });
      },
      saveAttempt: (attempt) => set({ attempts: [...get().attempts, attempt] }),
      removeAttempt: (id) => {
        const attempt = get().attempts.find((a) => a.id === id);
        if (attempt?.audioId) void deleteBlob('audio', attempt.audioId).catch(() => undefined);
        set({ attempts: get().attempts.filter((a) => a.id !== id) });
      },
    }),
    { name: 'gestor-estudio:mock', version: 1 },
  ),
);
