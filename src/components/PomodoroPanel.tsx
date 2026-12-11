import { useState } from 'react';
import { breakAction } from '../data/breakActions';
import type { Block } from '../data/types';
import { focusEvents, type FocusOutcome } from '../domain/dayLog';
import {
  currentPhase,
  phaseLabel,
  phaseProgress,
  PRESETS,
  remainingMs,
  splitCycles,
  type PomodoroConfig,
  type PomodoroRun,
} from '../domain/pomodoro';
import { formatCountdown, localMinutes } from '../domain/time';
import { useNow } from '../hooks/useNow';
import { ensureNotificationPermission, unlockAudio } from '../lib/alerts';
import { skipCurrentPhase } from '../lib/pomodoroEvents';
import { useDayLogStore } from '../store/dayLogStore';
import { usePomodoroStore } from '../store/pomodoroStore';
import { useSettingsStore } from '../store/settingsStore';
import { btn, input } from './ui';

interface PomodoroPanelProps {
  dayId: string;
  block: Block;
  /** True when the jornada is today and started: Pomodoro pauses also pause the day. */
  linkedToDay: boolean;
}

export function PomodoroPanel({ dayId, block, linkedToDay }: PomodoroPanelProps) {
  const run = usePomodoroStore((s) => s.run);
  const mine = run && run.dayId === dayId && run.blockId === block.id ? run : null;

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      {mine ? (
        <ActiveRun run={mine} block={block} linkedToDay={linkedToDay} />
      ) : (
        <Setup dayId={dayId} block={block} otherActive={!!run && run.status !== 'terminado'} />
      )}
    </div>
  );
}

function Setup({ dayId, block, otherActive }: { dayId: string; block: Block; otherActive: boolean }) {
  const config = useSettingsStore((s) => s.pomodoro);
  const setPomodoro = useSettingsStore((s) => s.setPomodoro);
  const prepare = usePomodoroStore((s) => s.prepare);
  const isPreset = PRESETS.some((p) => p.focusMin === config.focusMin && p.breakMin === config.breakMin);
  const [custom, setCustom] = useState(!isPreset);
  const phases = splitCycles(block.durationMin, config);

  const choose = (c: PomodoroConfig) => {
    setCustom(false);
    setPomodoro(c);
  };

  return (
    <div>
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

      <p className="mt-3 text-sm text-muted" aria-label="Ciclos del bloque">
        {phases.map((p) => `${p.kind === 'enfoque' ? 'Enfoque' : 'Descanso'} ${p.minutes}`).join(' · ')} ={' '}
        {block.durationMin} min
      </p>
      {otherActive && (
        <p className="mt-2 text-sm font-bold text-proyecto">
          Hay un Pomodoro activo en otro bloque. Si empiezas aquí, lo reemplazas.
        </p>
      )}
      <button type="button" className={`${btn.primary} mt-4 w-full`} onClick={() => prepare(dayId, block.id, phases)}>
        Usar este Pomodoro
      </button>
    </div>
  );
}

function ActiveRun({ run, block, linkedToDay }: { run: PomodoroRun; block: Block; linkedToDay: boolean }) {
  const now = useNow(1000);
  const { begin, pause, resume, clear } = usePomodoroStore();
  const dayLog = useDayLogStore();
  const [goal, setGoal] = useState('');
  const phase = currentPhase(run);
  const nowMs = now.getTime();

  const pauseBoth = () => {
    pause();
    if (linkedToDay) dayLog.pause(run.dayId, Math.floor(localMinutes(new Date())));
  };
  const resumeBoth = () => {
    resume();
    if (linkedToDay) dayLog.resume(run.dayId, Math.floor(localMinutes(new Date())));
  };

  if (run.status === 'terminado') {
    return (
      <div>
        <p className="text-xl font-bold">Ciclos completos.</p>
        <OutcomeQuestion dayId={run.dayId} blockId={block.id} />
        <button type="button" className={`${btn.secondary} mt-4`} onClick={clear}>
          Empezar de nuevo
        </button>
      </div>
    );
  }

  if (run.status === 'esperando' && phase) {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          unlockAudio();
          void ensureNotificationPermission();
          begin(goal);
          setGoal('');
        }}
      >
        <OutcomeQuestion dayId={run.dayId} blockId={block.id} />
        <p className="mt-2 text-sm font-bold uppercase tracking-wide text-muted">{phaseLabel(run)}</p>
        <p className="text-5xl font-bold tabular">{formatCountdown(phase.minutes)}</p>
        <label htmlFor="focus-goal" className="mt-4 block font-bold">
          ¿Qué voy a lograr en estos {phase.minutes} minutos?
        </label>
        <input
          id="focus-goal"
          className={`${input} mt-2 w-full`}
          value={goal}
          maxLength={140}
          placeholder="Una línea, concreta"
          onChange={(e) => setGoal(e.target.value)}
        />
        <button type="submit" className={`${btn.primary} mt-4 w-full`}>
          Empezar enfoque
        </button>
        <button type="button" className={`${btn.link} mt-2`} onClick={clear}>
          Cambiar el ritmo
        </button>
      </form>
    );
  }

  if (!phase) return null;
  const isBreak = phase.kind === 'descanso';
  const paused = run.status === 'pausado';

  return (
    <div className="flex flex-col items-center text-center">
      <ProgressRing
        progress={phaseProgress(run, nowMs)}
        label={phaseLabel(run)}
        time={formatCountdown(remainingMs(run, nowMs) / 60_000)}
        tone={isBreak ? 'break' : 'focus'}
        paused={paused}
      />
      {!isBreak && run.goal && (
        <p className="mt-3">
          <span className="text-muted">Objetivo: </span>
          {run.goal}
        </p>
      )}
      {isBreak && (
        <div className="mt-3 w-full text-left">
          <p className="rounded-xl bg-practica-soft p-3">
            <span className="font-bold">Para el descanso: </span>
            {breakAction(run.index)}
          </p>
          <OutcomeQuestion dayId={run.dayId} blockId={block.id} />
        </div>
      )}
      <div className="mt-4 grid w-full grid-cols-2 gap-2">
        {paused ? (
          <button type="button" className={btn.primary} onClick={resumeBoth}>
            Reanudar
          </button>
        ) : (
          <button type="button" className={btn.primary} onClick={pauseBoth}>
            Pausar
          </button>
        )}
        <button type="button" className={btn.secondary} onClick={skipCurrentPhase}>
          Saltar
        </button>
      </div>
    </div>
  );
}

/** "¿Lo logré?" for the latest focus of this block that has no answer yet. */
function OutcomeQuestion({ dayId, blockId }: { dayId: string; blockId: string }) {
  const log = useDayLogStore((s) => s.logs[dayId]);
  const setFocusOutcome = useDayLogStore((s) => s.setFocusOutcome);
  const pending = focusEvents(log)
    .filter((f) => f.blockId === blockId && !f.outcome)
    .at(-1);
  if (!pending) return null;

  const options: { value: FocusOutcome; text: string }[] = [
    { value: 'si', text: 'Sí' },
    { value: 'a-medias', text: 'A medias' },
    { value: 'no', text: 'No' },
  ];
  return (
    <div className="mt-3" role="group" aria-label="¿Lo logré?">
      <p className="font-bold">
        ¿Lo logré?{pending.goal && <span className="font-normal text-muted"> «{pending.goal}»</span>}
      </p>
      <div className="mt-2 flex gap-2">
        {options.map((o) => (
          <button key={o.value} type="button" className={btn.small} onClick={() => setFocusOutcome(dayId, pending.id, o.value)}>
            {o.text}
          </button>
        ))}
      </div>
    </div>
  );
}

function ProgressRing({
  progress,
  label,
  time,
  tone,
  paused,
}: {
  progress: number;
  label: string;
  time: string;
  tone: 'focus' | 'break';
  paused: boolean;
}) {
  const size = 240;
  const stroke = 14;
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--surface-2)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone === 'focus' ? 'var(--teoria)' : 'var(--practica)'}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" role="timer" aria-label={`${label}, quedan ${time}`}>
        <span className="text-sm font-bold uppercase tracking-wide text-muted">{paused ? 'En pausa' : label}</span>
        <span className="text-5xl font-bold tabular">{time}</span>
      </div>
    </div>
  );
}
