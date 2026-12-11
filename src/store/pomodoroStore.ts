import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  createRun,
  pauseRun,
  resumeRun,
  skipPhase,
  startPhase,
  tick,
  type Phase,
  type PomodoroRun,
  type RunEvent,
} from '../domain/pomodoro';

/*
 * The single active Pomodoro (one block at a time). Saved to localStorage, so a reload
 * or a killed tab picks up exactly where it was: the state is made of timestamps.
 * Actions that can end a phase return the events so the caller can alert and record them.
 */

interface PomodoroState {
  run: PomodoroRun | null;
  prepare: (dayId: string, blockId: string, phases: Phase[]) => void;
  begin: (goal: string) => void;
  pause: () => void;
  resume: () => void;
  skip: () => RunEvent[];
  tick: () => RunEvent[];
  clear: () => void;
}

export const usePomodoroStore = create<PomodoroState>()(
  persist(
    (set, get) => ({
      run: null,
      prepare: (dayId, blockId, phases) => set({ run: createRun(dayId, blockId, phases) }),
      begin: (goal) => {
        const run = get().run;
        if (run) set({ run: startPhase(run, Date.now(), goal) });
      },
      pause: () => {
        const run = get().run;
        if (run) set({ run: pauseRun(run, Date.now()) });
      },
      resume: () => {
        const run = get().run;
        if (run) set({ run: resumeRun(run, Date.now()) });
      },
      skip: () => {
        const run = get().run;
        if (!run) return [];
        const step = skipPhase(run, Date.now());
        set({ run: step.run });
        return step.events;
      },
      tick: () => {
        const run = get().run;
        if (!run) return [];
        const step = tick(run, Date.now());
        if (step.events.length > 0) set({ run: step.run });
        return step.events;
      },
      clear: () => set({ run: null }),
    }),
    { name: 'gestor-estudio:pomodoro', version: 1, partialize: (s) => ({ run: s.run }) },
  ),
);
