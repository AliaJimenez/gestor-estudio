import { useState } from 'react';
import { Link } from 'react-router';
import { findDay } from '../data/plan';
import type { IsoDate } from '../data/types';
import { dayStatus, jornadaOf } from '../domain/jornada';
import {
  freeStudyDates,
  mergeProposals,
  placedDays,
  undoableChange,
  type CalendarChange,
} from '../domain/reschedule';
import { addDays, formatDateShort } from '../domain/time';
import { useCalendarStore } from '../store/calendarStore';
import { useDayLogStore } from '../store/dayLogStore';
import { btn, input } from './ui';

/** Everything the calendar needs to tell the user, shown at the top of the Today screen. */
export function CalendarNotices({ today }: { today: IsoDate }) {
  const changes = useCalendarStore((s) => s.changes);
  const pending = useCalendarStore((s) => s.pending);
  const model = useCalendarStore();
  const logs = useDayLogStore((s) => s.logs);
  const latest = undoableChange(model);

  const unseen = changes.filter((c) => !c.seen && !c.undone);
  const jornadas = placedDays(model.placements)
    .map((p) => jornadaOf(model.placements, p.dayId)!)
    .map((j) => ({ j, status: dayStatus(j, logs[j.day.id], today) }));
  const toValidate = jornadas.filter(({ j, status }) => status === 'pendiente-validar' && j.date! < today);
  const pastPending = jornadas.filter(({ status }) => status === 'pendiente');

  if (!pending && unseen.length === 0 && toValidate.length === 0 && pastPending.length === 0) return null;

  return (
    <div className="mb-6 space-y-3" aria-label="Avisos del calendario">
      {pending && <OverflowPanel today={today} />}
      {unseen.map((change) => (
        <ChangeNotice key={change.id} change={change} canUndo={latest?.id === change.id} today={today} />
      ))}
      {toValidate.map(({ j }) => (
        <div key={j.day.id} role="status" className="rounded-2xl border border-line bg-surface-2 p-4">
          <p className="font-bold">
            {j.day.label} ({formatDateShort(j.date!)}) está pendiente de validar.
          </p>
          <p className="mt-1 text-sm text-muted">
            Terminaste todos los bloques, pero solo cuenta como completado después del cierre del día.
          </p>
          <Link to={`/cierre/${j.day.id}`} className={`${btn.small} mt-3`}>
            Cerrar el día
          </Link>
        </div>
      ))}
      {pastPending.map(({ j }) => (
        <PastPendingNotice key={j.day.id} dayId={j.day.id} date={j.date!} today={today} />
      ))}
    </div>
  );
}

function ChangeNotice({ change, canUndo, today }: { change: CalendarChange; canUndo: boolean; today: IsoDate }) {
  const { undo, acknowledge, moveRecovery, placements } = useCalendarStore();
  const [choosing, setChoosing] = useState(false);

  // For a partial day, the recovery blocks can go to another future jornada.
  const recovery = change.recovery;
  const targets = placedDays(placements).filter((p) => p.date >= today && p.dayId !== recovery?.hostDayId);

  return (
    <div role="status" className="rounded-2xl border-l-8 border-accent bg-surface p-4 shadow-sm">
      <p className="font-bold">{change.message}</p>
      {change.details.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
          {change.details.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btn.small} onClick={() => acknowledge(change.id)}>
          {change.needsReview ? 'Aceptar' : 'Entendido'}
        </button>
        {recovery && (
          <button type="button" className={btn.small} onClick={() => setChoosing((v) => !v)}>
            Elegir otra fecha
          </button>
        )}
        {canUndo && (
          <button type="button" className={btn.small} onClick={undo}>
            Deshacer
          </button>
        )}
      </div>
      {choosing && recovery && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Elegir jornada para la recuperación">
          {targets.map((t) => (
            <li key={t.dayId}>
              <button
                type="button"
                className={btn.small}
                onClick={() => {
                  moveRecovery(recovery.hostDayId, recovery.fromDayId, t.dayId);
                  acknowledge(change.id);
                }}
              >
                {findDay(t.dayId)?.label} · {formatDateShort(t.date)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function PastPendingNotice({ dayId, date, today }: { dayId: string; date: IsoDate; today: IsoDate }) {
  const model = useCalendarStore();
  const [open, setOpen] = useState(false);
  const options = freeStudyDates(model, today, addDays(model.deadline, 14));

  return (
    <div role="status" className="rounded-2xl border border-line bg-surface p-4">
      <p className="font-bold">
        {findDay(dayId)?.label} ({formatDateShort(date)}) quedó pendiente.
      </p>
      <button type="button" className={`${btn.small} mt-3`} onClick={() => setOpen((v) => !v)}>
        Mover a otra fecha
      </button>
      {open && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Fechas libres">
          {options.length === 0 && <li className="text-sm text-muted">No hay días de estudio libres.</li>}
          {options.map((d) => (
            <li key={d}>
              <button type="button" className={btn.small} onClick={() => model.moveDay(dayId, d)}>
                {formatDateShort(d)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Shown when a cascade would push jornadas past the deadline. Nothing moves until the user picks. */
function OverflowPanel({ today }: { today: IsoDate }) {
  const model = useCalendarStore();
  const logs = useDayLogStore((s) => s.logs);
  const [deadline, setDeadline] = useState(model.deadline);
  const pending = model.pending!;
  const proposals = mergeProposals(model, logs, today);
  const names = pending.overflowDayIds.map((id) => findDay(id)?.label).join(', ');

  return (
    <section
      role="alert"
      aria-labelledby="overflow-title"
      className="rounded-2xl border-2 border-proyecto bg-proyecto-soft p-4"
    >
      <h2 id="overflow-title" className="text-lg font-bold">
        Hay que decidir: la fecha límite no alcanza
      </h2>
      <p className="mt-1">
        No registraste actividad en {findDay(pending.dayId)?.label} ({formatDateShort(pending.date)}). Si lo muevo,{' '}
        {names} quedaría después del {formatDateShort(model.deadline)} (hasta el {formatDateShort(pending.lastDate)}).
        No cambio nada hasta que elijas.
      </p>

      <ol className="mt-4 space-y-4">
        <li>
          <p className="font-bold">1. Estudiar los sábados</p>
          <button type="button" className={`${btn.secondary} mt-2`} onClick={model.enableExtraSaturdays}>
            Activar sábados extra
          </button>
        </li>
        <li>
          <p className="font-bold">2. Fusionar dos jornadas</p>
          {proposals.length === 0 && <p className="text-sm text-muted">No hay jornadas futuras que se puedan fusionar.</p>}
          <ul className="mt-2 space-y-2">
            {proposals.map((p) => (
              <li key={`${p.intoDayId}-${p.fromDayId}`} className="rounded-xl bg-surface p-3">
                <p className="font-bold">
                  {findDay(p.intoDayId)?.label} + {findDay(p.fromDayId)?.label}
                </p>
                <p className="text-sm text-muted">{p.reason}</p>
                <button type="button" className={`${btn.small} mt-2`} onClick={() => model.merge(p)}>
                  Fusionar estas dos
                </button>
              </li>
            ))}
          </ul>
        </li>
        <li>
          <p className="font-bold">3. Cambiar la fecha límite</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="new-deadline">
              Nueva fecha límite
            </label>
            <input
              id="new-deadline"
              type="date"
              className={input}
              value={deadline}
              min={today}
              onChange={(e) => setDeadline(e.target.value)}
            />
            <button type="button" className={btn.secondary} onClick={() => model.setDeadline(deadline)}>
              Guardar fecha
            </button>
          </div>
        </li>
      </ol>

      <button type="button" className={`${btn.link} mt-4`} onClick={model.forcePending}>
        Mover igualmente, aunque me pase de la fecha
      </button>
    </section>
  );
}
