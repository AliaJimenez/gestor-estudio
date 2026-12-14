import { useState } from 'react';
import { Link } from 'react-router';
import { BLOCK_STYLES } from '../components/blockStyles';
import { agendaRange, type AgendaBlock } from '../components/agenda';
import { DayTrack, HourAxis } from '../components/DayAgenda';
import { CalendarNotices } from '../components/CalendarNotices';
import { btn, card, input } from '../components/ui';
import { BLOCK_TYPE_LABEL } from '../domain/blocks';
import { dateKind } from '../domain/calendar';
import { EMPTY_LOG, openPause, type DayLog } from '../domain/dayLog';
import { jornadaOnDate, scheduleInput, type Jornada } from '../domain/jornada';
import { computeMargin, placedDays } from '../domain/reschedule';
import { exceedsLimit, projectSchedule, statusLine, type Projection } from '../domain/schedule';
import { formatClock, formatCountdown, formatDateLong, formatDateShort, localMinutes, parseClock } from '../domain/time';
import { useNow } from '../hooks/useNow';
import { useToday } from '../hooks/useToday';
import { useCalendarStore } from '../store/calendarStore';
import { useDayLogStore } from '../store/dayLogStore';
import { usePomodoroStore } from '../store/pomodoroStore';
import { useCardsStore } from '../store/cardsStore';
import { dueCards } from '../domain/sm2';
import { useSettingsStore } from '../store/settingsStore';
import { phaseLabel, remainingMs } from '../domain/pomodoro';
import { findDay } from '../data/plan';
import { PLAN_START_DATE } from '../data/calendar';
import { UNITS } from '../game/content';
import { DAILY_GOAL_XP } from '../game/grade';
import { useGameStore } from '../store/gameStore';

export function TodayScreen() {
  const today = useToday();
  const placements = useCalendarStore((s) => s.placements);
  const jornada = jornadaOnDate(placements, today);

  return (
    <section>
      <CalendarNotices today={today} />
      <p className="text-sm font-bold uppercase tracking-wide text-muted">{formatDateLong(today)}</p>
      <div className="flex flex-wrap gap-2">
        <DueCardsLink today={today} />
        <PlayLink dayId={jornada?.day.id} today={today} />
      </div>
      {jornada ? <StudyDay jornada={jornada} /> : <RestDay today={today} />}
      <MarginLine today={today} />
    </section>
  );
}

/** Shortcut to the game: today's unit and the XP of the day. */
function PlayLink({ dayId, today }: { dayId?: string; today: string }) {
  const xp = useGameStore((s) => s.xpByDay[today] ?? 0);
  const unit = UNITS.find((u) => u.dayId === dayId);
  return (
    <Link to="/jugar" className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-4 text-sm font-bold text-accent-ink">
      Jugar{unit ? `: ${unit.title}` : ''} · <span className="tabular">{xp}/{DAILY_GOAL_XP} XP</span>
    </Link>
  );
}

/** "Tarjetas pendientes hoy" counter, always visible on Today. */
function DueCardsLink({ today }: { today: string }) {
  const cards = useCardsStore((s) => s.cards);
  const due = dueCards(cards, today).length;
  return (
    <Link
      to="/tarjetas"
      className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full bg-surface-2 px-4 text-sm font-bold"
    >
      Tarjetas pendientes hoy: <span className="tabular">{due}</span>
    </Link>
  );
}

function RestDay({ today }: { today: string }) {
  const placements = useCalendarStore((s) => s.placements);
  const logs = useDayLogStore((s) => s.logs);
  const upcoming = placedDays(placements).filter((p) => p.date > today);
  const left = placedDays(placements).filter((p) => !logs[p.dayId]?.closedAt).length;
  const next = upcoming[0];
  const kind = dateKind(today);

  return (
    <div className="mt-1">
      <h1 className="text-3xl font-bold">
        {today < PLAN_START_DATE
          ? `El plan empieza el ${formatDateLong(PLAN_START_DATE)}`
          : kind === 'estudio'
            ? 'Sin jornada hoy'
            : 'Descanso'}
      </h1>
      <p className="mt-3 text-lg">
        Faltan <strong>{left}</strong> {left === 1 ? 'jornada' : 'jornadas'}.
      </p>
      {next && (
        <p className="mt-1 text-muted">
          Próxima: {findDay(next.dayId)?.label}, el {formatDateShort(next.date)}.
        </p>
      )}
    </div>
  );
}

function StudyDay({ jornada }: { jornada: Jornada }) {
  const now = useNow(1000);
  const nowMin = localMinutes(now);
  const dayId = jornada.day.id;
  const log = useDayLogStore((s) => s.logs[dayId]) ?? EMPTY_LOG;
  const projection = projectSchedule(scheduleInput(jornada), log, nowMin);

  return (
    <div>
      <h1 className="mt-1 text-3xl font-bold">{jornada.day.label}</h1>
      {log.actualStart === undefined ? (
        <StartPanel jornada={jornada} nowMin={nowMin} />
      ) : (
        <LiveStatus jornada={jornada} log={log} projection={projection} nowMin={nowMin} nowMs={now.getTime()} />
      )}
      <Timeline jornada={jornada} projection={projection} log={log} nowMin={nowMin} />
    </div>
  );
}

/** "Empecé ahora" / "Empecé a las…" */
function StartPanel({ jornada, nowMin }: { jornada: Jornada; nowMin: number }) {
  const setStart = useDayLogStore((s) => s.setStart);
  const [custom, setCustom] = useState(formatClock(nowMin));
  const [showCustom, setShowCustom] = useState(false);
  const plan = projectSchedule(scheduleInput(jornada), EMPTY_LOG, nowMin);
  const ifNow = projectSchedule(scheduleInput(jornada), { ...EMPTY_LOG, actualStart: Math.floor(nowMin) }, nowMin);

  return (
    <div className={`${card} mt-4`}>
      <p className="text-muted">
        Plan: {jornada.day.plannedStart}–{formatClock(plan.plannedEnd)}. Si empiezas ahora, terminas a las{' '}
        <strong className="tabular text-ink">{formatClock(ifNow.projectedEnd)}</strong>.
      </p>
      <button
        type="button"
        className={`${btn.primary} mt-4 w-full`}
        onClick={() => setStart(jornada.day.id, Math.floor(nowMin))}
      >
        Empecé ahora
      </button>
      {!showCustom ? (
        <button type="button" className={`${btn.secondary} mt-3 w-full`} onClick={() => setShowCustom(true)}>
          Empecé a las…
        </button>
      ) : (
        <form
          className="mt-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setStart(jornada.day.id, parseClock(custom));
          }}
        >
          <label htmlFor="start-time" className="sr-only">
            Hora real de inicio
          </label>
          <input
            id="start-time"
            type="time"
            required
            className={`${input} flex-1 text-lg`}
            value={custom}
            onChange={(e) => setCustom(e.target.value)}
          />
          <button type="submit" className={btn.secondary}>
            Guardar
          </button>
        </form>
      )}
    </div>
  );
}

function LiveStatus({
  jornada,
  log,
  projection,
  nowMin,
  nowMs,
}: {
  jornada: Jornada;
  log: DayLog;
  projection: Projection;
  nowMin: number;
  nowMs: number;
}) {
  const dayId = jornada.day.id;
  const { finishBlock, pause, resume, setCompressBreaks, setStart } = useDayLogStore();
  const dayLimitMin = useSettingsStore((s) => s.dayLimitMin);
  const [editingStart, setEditingStart] = useState(false);
  const [startText, setStartText] = useState(formatClock(log.actualStart ?? nowMin));

  const current = projection.currentIndex !== null ? projection.blocks[projection.currentIndex] : undefined;
  const next = projection.currentIndex !== null ? projection.blocks[projection.currentIndex + 1] : undefined;
  const paused = openPause(log);
  const late = projection.deltaMin > 1;
  const pomodoro = usePomodoroStore();
  const run = pomodoro.run?.dayId === dayId ? pomodoro.run : null;

  // "Pausar" stops the day and this jornada's Pomodoro together (and vice versa).
  const pauseDay = () => {
    pause(dayId, Math.floor(nowMin));
    if (run) pomodoro.pause();
  };
  const resumeDay = () => {
    resume(dayId, Math.floor(nowMin));
    if (run) pomodoro.resume();
  };

  return (
    <div className="mt-4 space-y-4">
      <div className={card}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            className={`rounded-full px-3 py-1 text-sm font-bold ${
              late ? 'bg-proyecto-soft text-proyecto' : 'bg-practica-soft text-practica'
            }`}
            role="status"
          >
            {statusLine(projection.deltaMin)}
          </p>
          <div className="text-right">
            <p className="text-xs text-muted">Terminas a las</p>
            <p
              className="font-display text-5xl font-bold leading-none tabular"
              aria-label={`Hora de fin proyectada ${formatClock(projection.projectedEnd)}`}
            >
              {formatClock(projection.projectedEnd)}
            </p>
          </div>
        </div>
        <p className="mt-2 text-sm text-muted tabular">
          Empezaste a las {formatClock(log.actualStart!)} · plan original hasta las {formatClock(projection.plannedEnd)}
        </p>
        {exceedsLimit(projection, dayLimitMin) && (
          <p role="alert" className="mt-3 rounded-lg bg-proyecto-soft p-3 text-sm font-bold text-proyecto">
            Pasas de tu hora límite ({formatClock(dayLimitMin)}). Puedes comprimir las pausas o mover un bloque a mañana.
          </p>
        )}
      </div>

      {current && (
        <div className={`rounded-2xl p-4 ${BLOCK_STYLES[current.block.type].soft}`}>
          {projection.phase === 'bloque' || projection.phase === 'pausado' ? (
            <>
              <p className="text-sm font-bold uppercase tracking-wide text-muted">
                {paused ? 'En pausa' : 'Ahora'} · {BLOCK_TYPE_LABEL[current.block.type]}
              </p>
              <p className="text-xl font-bold">{current.block.title}</p>
              <p className="mt-2 text-5xl font-bold tabular" aria-live="off">
                {formatCountdown(current.end - nowMin)}
              </p>
              <p className="text-sm text-muted tabular">
                {formatClock(current.start)}–{formatClock(current.end)}
              </p>
            </>
          ) : (
            <>
              <p className="text-sm font-bold uppercase tracking-wide text-muted">Descanso</p>
              <p className="text-xl font-bold">
                Siguiente: {current.block.title} a las <span className="tabular">{formatClock(current.start)}</span>
              </p>
              <p className="mt-2 text-5xl font-bold tabular">{formatCountdown(current.start - nowMin)}</p>
            </>
          )}
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              className={btn.primary}
              onClick={() => finishBlock(dayId, current.block.id, Math.floor(nowMin))}
            >
              Terminé este bloque
            </button>
            {paused ? (
              <button type="button" className={btn.secondary} onClick={resumeDay}>
                Reanudar
              </button>
            ) : (
              <button type="button" className={btn.secondary} onClick={pauseDay}>
                Pausar
              </button>
            )}
          </div>
          {run && run.status !== 'terminado' && (
            <Link
              to={`/bloque/${run.dayId}/${run.blockId}`}
              className="mt-3 flex min-h-11 items-center justify-between rounded-xl bg-surface-2 px-3 font-bold"
            >
              <span>Pomodoro · {phaseLabel(run)}</span>
              <span className="tabular">
                {run.status === 'esperando' ? 'listo para empezar' : formatCountdown(remainingMs(run, nowMs) / 60_000)}
              </span>
            </Link>
          )}
          <Link to={`/bloque/${dayId}/${current.block.id}`} className={`${btn.link} mt-2`}>
            Ver recursos, cómo estudiarlo y Pomodoro
          </Link>
        </div>
      )}

      {projection.phase === 'terminado' && (
        <div className={`${card} bg-practica-soft`} role="status">
          {log.closedAt ? (
            <>
              <p className="text-xl font-bold">Día completado.</p>
              <Link to="/diario" className={`${btn.link} mt-1`}>
                Ver el cierre en el diario
              </Link>
            </>
          ) : (
            <>
              <p className="text-xl font-bold">Terminaste todos los bloques.</p>
              <p className="mt-1 text-muted">
                Solo cuenta como completado después del cierre: explica de memoria lo que aprendiste.
              </p>
              <Link to={`/cierre/${dayId}`} className={`${btn.primary} mt-4 w-full`}>
                Cerrar el día
              </Link>
            </>
          )}
        </div>
      )}

      {next && (
        <p className="text-muted">
          Después: <strong className="text-ink">{next.block.title}</strong>, a las{' '}
          <span className="tabular">{formatClock(next.start)}</span>
        </p>
      )}

      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <label className="flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            role="switch"
            className="h-6 w-6 accent-[var(--accent)]"
            checked={log.compressBreaks}
            onChange={(e) => setCompressBreaks(dayId, e.target.checked)}
          />
          <span>Comprimir pausas (mínimo 15 min)</span>
        </label>
        <button type="button" className={btn.link} onClick={() => setEditingStart((v) => !v)}>
          Corregir hora de inicio
        </button>
      </div>
      {editingStart && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setStart(dayId, parseClock(startText));
            setEditingStart(false);
          }}
        >
          <label htmlFor="fix-start" className="sr-only">
            Hora real de inicio
          </label>
          <input
            id="fix-start"
            type="time"
            required
            className={`${input} flex-1`}
            value={startText}
            onChange={(e) => setStartText(e.target.value)}
          />
          <button type="submit" className={btn.secondary}>
            Guardar
          </button>
        </form>
      )}
    </div>
  );
}

/** The day as an agenda (same view as Horario), with a quick undo for the last finished block. */
function Timeline({
  jornada,
  projection,
  log,
  nowMin,
}: {
  jornada: Jornada;
  projection: Projection;
  log: DayLog;
  nowMin: number;
}) {
  const unfinishBlock = useDayLogStore((s) => s.unfinishBlock);
  const lastDone = [...log.events].reverse().find((e) => e.kind === 'blockDone');
  const lastDoneBlock = lastDone?.kind === 'blockDone' ? jornada.blocks.find((b) => b.block.id === lastDone.blockId) : undefined;
  const done = new Set(log.events.flatMap((e) => (e.kind === 'blockDone' ? [e.blockId] : [])));
  const blocks: AgendaBlock[] = projection.blocks.map((pb, i) => ({
    ...pb,
    extra: jornada.blocks[i]?.extra,
    done: done.has(pb.block.id),
  }));
  const range = agendaRange([blocks]);
  const started = projection.phase !== 'sin-empezar';
  const pxPerMin = 1.1;

  return (
    <section className="mt-6">
      <h2 className="mb-2 text-lg font-bold">Tu día</h2>
      <div className="flex rounded-2xl border border-line bg-surface py-4 pr-3">
        <HourAxis range={range} pxPerMin={pxPerMin} />
        <DayTrack
          dayId={jornada.day.id}
          date={jornada.date ?? ''}
          blocks={blocks}
          range={range}
          pxPerMin={pxPerMin}
          currentIndex={started && projection.phase === 'bloque' ? projection.currentIndex : null}
          nowMin={started ? nowMin : undefined}
        />
      </div>
      {lastDoneBlock && (
        <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
          Último terminado: {lastDoneBlock.block.title}
          <button
            type="button"
            className={btn.small}
            onClick={() => unfinishBlock(jornada.day.id, lastDoneBlock.block.id)}
            aria-label={`Deshacer «terminé» en ${lastDoneBlock.block.title}`}
          >
            Deshacer
          </button>
        </p>
      )}
    </section>
  );
}

function MarginLine({ today }: { today: string }) {
  const model = useCalendarStore();
  const logs = useDayLogStore((s) => s.logs);
  const m = computeMargin(model, logs, today);
  return (
    <p className="mt-8 text-sm text-muted">
      Hasta el {formatDateShort(model.deadline)} quedan {m.studyDaysLeft} días de estudio para {m.jornadasLeft}{' '}
      {m.jornadasLeft === 1 ? 'jornada' : 'jornadas'}: margen de{' '}
      <strong className={m.margin < 0 ? 'text-proyecto' : 'text-ink'}>{m.margin}</strong>.
    </p>
  );
}
