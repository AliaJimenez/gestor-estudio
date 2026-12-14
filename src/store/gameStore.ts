import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { localDate } from '../domain/time';

/* Progress of the game: XP per day, finished steps and viewing preferences. Synced between devices. */

export type CaptionLang = 'es' | 'en';

interface GameState {
  /** Step key -> time it was finished (ms). */
  done: Record<string, number>;
  /** Local date (YYYY-MM-DD) -> XP earned that day. */
  xpByDay: Record<string, number>;
  /** Best combo ever, for the profile. */
  bestCombo: number;
  capLang: CaptionLang;
  muted: boolean;
  finish: (key: string, xp: number) => void;
  addXp: (xp: number) => void;
  noteCombo: (combo: number) => void;
  setCapLang: (lang: CaptionLang) => void;
  setMuted: (muted: boolean) => void;
  reset: () => void;
}

const today = () => localDate(new Date());

export const totalXp = (xpByDay: Record<string, number>) => Object.values(xpByDay).reduce((a, b) => a + b, 0);

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      done: {},
      xpByDay: {},
      bestCombo: 0,
      capLang: 'es',
      muted: false,
      // XP counts once per step: replaying a finished level is practice, not farming.
      finish: (key, xp) => {
        const s = get();
        if (s.done[key]) return;
        const d = today();
        set({ done: { ...s.done, [key]: Date.now() }, xpByDay: { ...s.xpByDay, [d]: (s.xpByDay[d] ?? 0) + xp } });
      },
      addXp: (xp) => {
        const d = today();
        set({ xpByDay: { ...get().xpByDay, [d]: (get().xpByDay[d] ?? 0) + xp } });
      },
      noteCombo: (combo) => combo > get().bestCombo && set({ bestCombo: combo }),
      setCapLang: (capLang) => set({ capLang }),
      setMuted: (muted) => set({ muted }),
      reset: () => set({ done: {}, xpByDay: {}, bestCombo: 0 }),
    }),
    { name: 'gestor-estudio:game', version: 1 },
  ),
);
