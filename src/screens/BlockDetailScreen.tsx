import type { ReactNode } from "react";
import { Link, useParams } from 'react-router';
import { BLOCK_STYLES } from '../components/blockStyles';
import { Icon } from '../components/Icon';
import { findBlock } from '../data/plan';
import { INTERLEAVE_TIP, STUDY_METHODS } from '../data/studyMethods';
import { BLOCK_TYPE_LABEL, expectedOutcome, hostOf, suggestedResourceMinutes } from '../domain/blocks';
import { plannedSchedule } from '../domain/schedule';
import { formatClock, formatDateLong, formatDuration } from '../domain/time';
import { useCalendarStore } from '../store/calendarStore';

export function BlockDetailScreen() {
  const { dayId = '', blockId = '' } = useParams();
  const found = findBlock(dayId, blockId);
  const currentDate = useCalendarStore((s) => s.currentDates[dayId]);

  if (!found) {
    return (
      <section>
        <h1 className="text-2xl font-bold">Bloque no encontrado</h1>
        <Link to="/horario" className="mt-4 inline-block font-bold text-accent underline">
          Volver al horario
        </Link>
      </section>
    );
  }

  const { day, block } = found;
  const timed = plannedSchedule(day).find((t) => t.block.id === block.id)!;
  const style = BLOCK_STYLES[block.type];
  const minutesPerResource = suggestedResourceMinutes(day);

  return (
    <article className="mx-auto max-w-2xl">
      <Link to="/horario" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent">
        <Icon name="back" className="h-5 w-5" />
        Horario
      </Link>

      <header className={`mt-2 rounded-2xl border-l-8 p-4 ${style.soft} ${style.bar}`}>
        <p className={`text-sm font-bold uppercase tracking-wide ${style.text}`}>
          {BLOCK_TYPE_LABEL[block.type]} · {day.label}
        </p>
        <h1 className="mt-1 text-2xl font-bold leading-tight">{block.title}</h1>
        <p className="mt-2 text-muted">
          <span className="capitalize">{formatDateLong(currentDate ?? day.originalDate)}</span>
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
          {day.resources.map((resource, index) => (
            <li key={resource.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-surface-2 font-bold tabular">
                {index + 1}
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
