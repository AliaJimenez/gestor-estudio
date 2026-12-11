import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { DEFAULT_POMODORO, type PomodoroConfig } from '../domain/pomodoro';

/*
 * User preferences. Milestone 8 adds the Settings screen. Calendar settings
 * (deadline, extra Saturdays) live in calendarStore because the rescheduling logic
 * needs them together with the placements.
 */

export type Theme = 'sistema' | 'claro' | 'oscuro';

interface SettingsState {
  /** Warn when the projected end of the day passes this time (minutes since midnight). */
  dayLimitMin: number;
  pomodoro: PomodoroConfig;
  soundOn: boolean;
  vibrationOn: boolean;
  theme: Theme;
  setDayLimit: (minutes: number) => void;
  setPomodoro: (config: PomodoroConfig) => void;
  setSound: (on: boolean) => void;
  setVibration: (on: boolean) => void;
  setTheme: (theme: Theme) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      dayLimitMin: 20 * 60,
      pomodoro: DEFAULT_POMODORO,
      soundOn: true,
      vibrationOn: true,
      theme: 'sistema',
      setDayLimit: (minutes) => set({ dayLimitMin: minutes }),
      setPomodoro: (config) => set({ pomodoro: config }),
      setSound: (on) => set({ soundOn: on }),
      setVibration: (on) => set({ vibrationOn: on }),
      setTheme: (theme) => set({ theme }),
    }),
    { name: 'gestor-estudio:settings', version: 1 },
  ),
);
