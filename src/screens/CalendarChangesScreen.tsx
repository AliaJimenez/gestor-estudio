import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { btn, card } from '../components/ui';
import { findDay, PLAN } from '../data/plan';
import { computeMargin, undoableChange } from '../domain/reschedule';
import { formatDateShort } from '../domain/time';
import { useToday } from '../hooks/useToday';
import { useCalendarStore } from '../store/calendarStore';
import { useDayLogStore } from '../store/dayLogStore';

const KIND_LABEL = {
  perdido: 'Día perdido',
  parcial: 'Día a medias',
  manual: 'Movido a mano',
  fusion: 'Fusión',
  'recuperacion-movida': 'Recuperación movida',
  refuerzo: 'Refuerzo',
} as const;

/** History of every calendar change, newest first, plus original vs current dates. */
export function CalendarChangesScreen() {
  const today = useToday();
  const model = useCalendarStore();
  const logs = useDayLogStore((s) => s.logs);
  const latest = undoableChange(model);
  const margin = computeMargin(model, logs, today);
  const changes = [...model.changes].reverse();

  return (
    <section className="mx-auto max-w-2xl">
      <Link to="/mas" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent">
        <Icon name="back" className="h-5 w-5" />
        Más
      </Link>
      <h1 className="mt-1 text-2xl font-bold">Cambios del calendario</h1>
      <p className="mt-2 text-muted">
        Fecha límite: {formatDateShort(model.deadline)} · margen de {margin.margin}{' '}
        {Math.abs(margin.margin) === 1 ? 'día' : 'días'}
        {model.rules.extraSaturdays && ' · sábados extra activados'}
      </p>

      <h2 className="mt-6 mb-2 text-lg font-bold">Historial</h2>
      {changes.length === 0 && <p className="text-muted">Todavía no hubo cambios.</p>}
      <ol className="space-y-3">
        {changes.map((c) => (
          <li key={c.id} className={`${card} ${c.undone ? 'opacity-60' : ''}`}>
            <p className="text-sm text-muted">
              {KIND_LABEL[c.kind]} · {new Date(c.at).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' })}
              {c.undone && ' · deshecho'}
            </p>
            <p className="mt-1 font-bold">{c.message}</p>
            {c.details.length > 0 && (
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
                {c.details.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            )}
            {latest?.id === c.id && (
              <button type="button" className={`${btn.small} mt-3`} onClick={model.undo}>
                Deshacer
              </button>
            )}
          </li>
        ))}
      </ol>

      <h2 className="mt-8 mb-2 text-lg font-bold">Fecha original y fecha actual</h2>
      <div className="overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th scope="col" className="p-2">Jornada</th>
              <th scope="col" className="p-2">Original</th>
              <th scope="col" className="p-2">Actual</th>
            </tr>
          </thead>
          <tbody>
            {PLAN.map((day) => {
              const placement = model.placements[day.id];
              const moved = placement.date !== day.originalDate;
              return (
                <tr key={day.id} className="border-t border-line">
                  <td className="p-2 font-bold">{day.label}</td>
                  <td className="p-2 tabular">{formatDateShort(day.originalDate)}</td>
                  <td className={`p-2 tabular ${moved ? 'font-bold' : ''}`}>
                    {placement.date
                      ? formatDateShort(placement.date)
                      : `fusionada con ${findDay(placement.mergedInto ?? '')?.label ?? '—'}`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
