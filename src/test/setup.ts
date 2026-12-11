import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';
import { initialModel } from '../domain/reschedule';
import { useCalendarStore } from '../store/calendarStore';
import { useDayLogStore } from '../store/dayLogStore';
import { usePomodoroStore } from '../store/pomodoroStore';
import { useStudyStore } from '../store/studyStore';
import { useCardsStore } from '../store/cardsStore';

// Stores are module singletons: reset them so every test starts from a clean state.
afterEach(() => {
  cleanup();
  localStorage.clear();
  useCalendarStore.setState(initialModel());
  useDayLogStore.setState({ logs: {} });
  usePomodoroStore.setState({ run: null });
  useStudyStore.setState({ steps: {}, notes: {} });
  useCardsStore.setState({ cards: [] });
});
