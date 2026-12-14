import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { initialModel } from '../domain/reschedule';
import { useCalendarStore } from '../store/calendarStore';
import { useDayLogStore } from '../store/dayLogStore';
import { usePomodoroStore } from '../store/pomodoroStore';
import { useStudyStore } from '../store/studyStore';
import { useCardsStore } from '../store/cardsStore';
import { DEFAULT_QUESTIONS } from '../data/questionBank';
import { useMockStore } from '../store/mockStore';
import { useClosureStore } from '../store/closureStore';
import { useJournalStore } from '../store/journalStore';
import { useGameStore } from '../store/gameStore';

// Stores are module singletons: reset them so every test starts from a clean state.
afterEach(() => {
  cleanup();
  localStorage.clear();
  useCalendarStore.setState(initialModel());
  useDayLogStore.setState({ logs: {} });
  usePomodoroStore.setState({ run: null });
  useStudyStore.setState({ steps: {}, notes: {} });
  useCardsStore.setState({ cards: [] });
  useMockStore.setState({ questions: [...DEFAULT_QUESTIONS], attempts: [] });
  useClosureStore.setState({ drafts: {}, closures: {} });
  useJournalStore.setState({ errors: [], checklist: {} });
  useGameStore.setState({ done: {}, xpByDay: {}, bestCombo: 0, capLang: 'es', muted: false });
});
