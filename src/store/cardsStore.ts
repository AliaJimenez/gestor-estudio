import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { ImportedCard } from '../domain/csv';
import { newCard, review, type Card, type Grade } from '../domain/sm2';
import { localDate } from '../domain/time';

/* Flashcards with their spaced-repetition state. */

interface CardsState {
  cards: Card[];
  add: (front: string, back: string, link?: { dayId?: string; blockId?: string }) => Card;
  update: (id: string, changes: Pick<Card, 'front' | 'back'> & { dayId?: string; blockId?: string }) => void;
  remove: (id: string) => void;
  grade: (id: string, grade: Grade) => void;
  importMany: (cards: ImportedCard[]) => number;
}

const today = () => localDate(new Date());

export const useCardsStore = create<CardsState>()(
  persist(
    (set, get) => ({
      cards: [],
      add: (front, back, link) => {
        const card = newCard(crypto.randomUUID(), front, back, today(), link);
        set({ cards: [...get().cards, card] });
        return card;
      },
      update: (id, changes) =>
        set({
          cards: get().cards.map((c) =>
            c.id === id ? { ...c, ...changes, front: changes.front.trim(), back: changes.back.trim() } : c,
          ),
        }),
      remove: (id) => set({ cards: get().cards.filter((c) => c.id !== id) }),
      grade: (id, grade) => set({ cards: get().cards.map((c) => (c.id === id ? review(c, grade, today()) : c)) }),
      importMany: (imported) => {
        // Skip cards that already exist with the same front and back.
        const existing = new Set(get().cards.map((c) => `${c.front}\u0000${c.back}`));
        const fresh = imported
          .filter((c) => !existing.has(`${c.front}\u0000${c.back}`))
          .map((c) => newCard(crypto.randomUUID(), c.front, c.back, today()));
        set({ cards: [...get().cards, ...fresh] });
        return fresh.length;
      },
    }),
    { name: 'gestor-estudio:cards', version: 1 },
  ),
);
