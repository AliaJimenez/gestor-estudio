import { Link } from 'react-router';
import { findDay } from '../data/plan';
import { dateKind } from '../domain/calendar';
import { formatDateLong } from '../domain/time';
import { useToday } from '../hooks/useToday';
import { dayIdOnDate, useCalendarStore } from '../store/calendarStore';

/** Milestone 1 version: shows which jornada is today. Live schedule arrives in milestone 2. */
export function TodayScreen() {
  const today = useToday();
  const currentDates = useCalendarStore((s) => s.currentDates);
  const dayId = dayIdOnDate(currentDates, today);
  const day = dayId ? findDay(dayId) : undefined;
  const kind = dateKind(today);

  return (
    <section>
      <p className="text-sm font-bold uppercase tracking-wide text-muted">{formatDateLong(today)}</p>
      <h1 className="mt-1 text-3xl font-bold">{day ? day.label : kind === 'estudio' ? 'Sin jornada' : 'Descanso'}</h1>
      <p className="mt-3 text-muted">El horario en vivo con «Empecé ahora» llega en el hito 2.</p>
      <Link
        to="/horario"
        className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-accent px-5 font-bold text-accent-ink"
      >
        Ver el horario
      </Link>
    </section>
  );
}
