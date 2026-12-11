import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/*
 * User preferences. Milestone 8 adds the Settings screen; for now only the daily
 * limit exists. Calendar settings (deadline, extra Saturdays) live in calendarStore
 * because the rescheduling logic needs them together with the placements.
 */

interface SettingsState {
  /** Warn when the projected end of the day passes this time (minutes since midnight). */
  dayLimitMin: number;
  setDayLimit: (minutes: number) => void;
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      dayLimitMin: 20 * 60,
      setDayLimit: (minutes) => set({ dayLimitMin: minutes }),
    }),
    { name: 'gestor-estudio:settings', version: 1 },
  ),
);
