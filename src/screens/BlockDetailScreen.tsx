import type { ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { BLOCK_STYLES } from '../components/blockStyles';
import { Icon } from '../components/Icon';
import { PomodoroPanel } from '../components/PomodoroPanel';
import { btn } from '../components/ui';
import { findDay } from '../data/plan';
import { INTERLEAVE_TIP, STUDY_METHODS } from '../data/studyMethods';
import { BLOCK_TYPE_LABEL, expectedOutcome, hostOf, suggestedResourceMinutes } from '../domain/blocks';
import { doneBlockIds } from '../domain/dayLog';
import { jornadaOf, jornadaTimeline } from '../domain/jornada';
import { formatClock, formatDateLong, formatDuration, localMinutes } from '../domain/time';
import { useNow } from '../hooks/useNow';
import { useToday } from '../hooks/useToday';
import { useCalendarStore } from '../store/calendarStore';
import { useDayLogStore } from '../store/dayLogStore';

export function BlockDetailScreen() {
  const { dayId = '', blockId = '' } = useParams();
  const today = useToday();
  const now = useNow(30_000);
  const placements = useCalendarStore((s) => s.placements);
  const log = useDayLogStore((s) => s.logs[dayId]);
  const finishBlock = useDayLogStore((s) => s.finishBlock);

  const jornada = jornadaOf(placements, dayId);
  const index = jornada?.blocks.findIndex((b) => b.block.id === blockId) ?? -1;

  if (!jornada || index < 0) {
    return (
      <section>
        <h1 className="text-2xl font-bold">Bloque no encontrado</h1>
        <Link to="/horario" className="mt-4 inline-block font-bold text-accent underline">
          Volver al horario
        </Link>
      </section>
    );
  }

  const { block, extra } = jornada.blocks[index];
  const day = jornada.day;
  // Recovery or merged blocks keep the resources of the jornada they come from.
  const sourceDay = (extra && findDay(extra.fromDayId)) || day;
  const timed = jornadaTimeline(jornada, log, today, localMinutes(now))[index];
  const style = BLOCK_STYLES[block.type];
  const minutesPerResource = suggestedResourceMinutes(sourceDay);
  const isDone = doneBlockIds(log).has(block.id);
  const canFinish = jornada.date === today && log?.actualStart !== undefined && !isDone;

  return (
    <article className="mx-auto max-w-2xl">
      <Link to="/horario" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent">
        <Icon name="back" className="h-5 w-5" />
        Horario
      </Link>

      <header className={`mt-2 rounded-2xl border-l-8 p-4 ${style.soft} ${style.bar}`}>
        <p className={`text-sm font-bold uppercase tracking-wide ${style.text}`}>
          {BLOCK_TYPE_LABEL[block.type]} · {day.label}
          {extra && ` · ${extra.reason === 'fusion' ? 'fusionado' : 'recuperación'} de ${sourceDay.label}`}
        </p>
        <h1 className="mt-1 text-2xl font-bold leading-tight">{block.title}</h1>
        <p className="mt-2 text-muted">
          <span className="capitalize">{jornada.date ? formatDateLong(jornada.date) : 'sin fecha'}</span>
          {' · '}
          <span className="tabular">
            {formatClock(timed.start)}–{formatClock(timed.end)}
          </span>
          {' · '}
          {formatDuration(block.durationMin)}
          {block.breakAfterMin > 0 && <> · luego pausa de {formatDuration(block.breakAfterMin)}</>}
        </p>
      </header>

      <Section title="Objetivo">
        <p>{block.description}</p>
        <p className="mt-3 rounded-lg bg-surface-2 p-3">
          <span className="font-bold">Al terminar debo poder: </span>
          {expectedOutcome(block)}
        </p>
      </Section>

      <Section title="Recursos en orden">
        <ol className="space-y-2">
          {sourceDay.resources.map((resource, position) => (
            <li key={resource.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 font-bold tabular">
                {position + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-bold leading-snug">{resource.title}</p>
                <p className="text-sm text-muted">
                  {hostOf(resource.url)} · aprox. {minutesPerResource} min
                </p>
              </div>
              <a
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir ${resource.title} en otra pestaña`}
                className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-line text-accent"
              >
                <Icon name="external" className="h-5 w-5" />
              </a>
            </li>
          ))}
        </ol>
      </Section>

      <Section title="Cómo estudiarlo">
        <ol className="list-decimal space-y-2 pl-6">
          {STUDY_METHODS[block.type].map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
        {block.type === 'practica' && <p className="mt-3 text-sm text-muted">{INTERLEAVE_TIP}</p>}
      </Section>

      <Section title="Pomodoro">
        <PomodoroPanel dayId={day.id} block={block} linkedToDay={jornada.date === today && log?.actualStart !== undefined} />
      </Section>

      <div className="mt-8">
        {isDone ? (
          <p className="rounded-xl bg-practica-soft p-4 font-bold">Bloque terminado.</p>
        ) : canFinish ? (
          <button
            type="button"
            className={`${btn.primary} w-full`}
            onClick={() => finishBlock(day.id, block.id, Math.floor(localMinutes(new Date())))}
          >
            Terminé este bloque
          </button>
        ) : (
          <p className="text-sm text-muted">
            «Terminé este bloque» se activa el día de la jornada, después de tocar «Empecé ahora» en Hoy.
          </p>
        )}
      </div>
    </article>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}
