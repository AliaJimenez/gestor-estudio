import { useState } from 'react';
import { PRESETS, type PomodoroConfig } from '../domain/pomodoro';
import { useSettingsStore } from '../store/settingsStore';
import { btn, input } from './ui';

/** Pomodoro rhythm picker (25/5, 50/10, 90/15 or custom), saved in Settings. */
export function PomodoroRhythm() {
  const config = useSettingsStore((s) => s.pomodoro);
  const setPomodoro = useSettingsStore((s) => s.setPomodoro);
  const isPreset = PRESETS.some((p) => p.focusMin === config.focusMin && p.breakMin === config.breakMin);
  const [custom, setCustom] = useState(!isPreset);

  const choose = (c: PomodoroConfig) => {
    setCustom(false);
    setPomodoro(c);
  };

  return (
    <fieldset>
      <legend className="font-bold">Ritmo</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {PRESETS.map((p) => {
          const selected = !custom && p.focusMin === config.focusMin && p.breakMin === config.breakMin;
          return (
            <button
              key={`${p.focusMin}/${p.breakMin}`}
              type="button"
              aria-pressed={selected}
              className={`${btn.small} ${selected ? 'border-accent bg-accent text-accent-ink' : ''}`}
              onClick={() => choose(p)}
            >
              {p.focusMin}/{p.breakMin}
            </button>
          );
        })}
        <button
          type="button"
          aria-pressed={custom}
          className={`${btn.small} ${custom ? 'border-accent bg-accent text-accent-ink' : ''}`}
          onClick={() => setCustom(true)}
        >
          Personalizado
        </button>
      </div>
      {custom && (
        <div className="mt-3 flex flex-wrap gap-3">
          <label className="flex items-center gap-2">
            Enfoque
            <input
              type="number"
              min={5}
              max={180}
              className={`${input} w-20`}
              value={config.focusMin}
              onChange={(e) => setPomodoro({ ...config, focusMin: Math.max(5, Number(e.target.value) || 5) })}
            />
            min
          </label>
          <label className="flex items-center gap-2">
            Descanso
            <input
              type="number"
              min={0}
              max={60}
              className={`${input} w-20`}
              value={config.breakMin}
              onChange={(e) => setPomodoro({ ...config, breakMin: Math.max(0, Number(e.target.value) || 0) })}
            />
            min
          </label>
        </div>
      )}
    </fieldset>
  );
}
