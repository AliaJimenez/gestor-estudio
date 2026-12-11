import { useState } from 'react';
import { Link } from 'react-router';
import { BLOCK_STYLES } from '../components/blockStyles';
import { Icon } from '../components/Icon';
import { findDay } from '../data/plan';
import type { BlockType, Day } from '../data/types';
import { BLOCK_TYPE_LABEL, BLOCK_TYPES, extraReasonLabel } from '../domain/blocks';
import { doneBlockIds } from '../domain/dayLog';
import { dayStatus, jornadaOf, jornadaTimeline, type DayStatus } from '../domain/jornada';
import { currentDatesOf } from '../domain/reschedule';
import { capitalizeFirst, formatClock, formatDateLong, formatDateShort, localMinutes, startOfWeek } from '../domain/time';
import { planWeeks, weekColumns, type WeekColumn } from '../domain/weekView';
import { useNow } from '../hooks/useNow';
import { useToday } from '../hooks/useToday';
import { useCalendarStore } from '../store/calendarStore';
import { useDayLogStore } from '../store/dayLogStore';

const STATUS_TEXT: Partial<Record<DayStatus, string>> = {
  completado: 'Completado',
  'pendiente-validar': 'Falta el cierre',
  pendiente: 'Pendiente',
};

/** "14 – 18 dic" style label for a week. */
function weekLabel(columns: WeekColumn[]): string {
  const first = formatDateShort(columns[0].date).split(' ').slice(1).join(' ');
  const last = formatDateShort(columns[columns.length - 1].date).split(' ').slice(1).join(' ');
  return `${first} – ${last}`;
}

function columnSubtitle(column: WeekColumn, day: Day | undefined): string {
  if (day) return day.label;
  if (column.kind === 'libre') return 'Libre';
  if (column.kind === 'fin-de-semana') return 'Descanso';
  return 'Sin jornada';
}

export function ScheduleScreen() {
  const today = useToday();
  const placements = useCalendarStore((s) => s.placements);
  const rules = useCalendarStore((s) => s.rules);
  const deadline = useCalendarStore((s) => s.deadline);
  const logs = useDayLogStore((s) => s.logs);
  const currentDates = currentDatesOf(placements);
  const weeks = planWeeks(currentDates, deadline);

  const todayWeek = startOfWeek(today);
  const defaultIndex = Math.max(0, weeks.indexOf(todayWeek));
  const [weekIndex, setWeekIndex] = useState(defaultIndex);
  const safeIndex = Math.min(weekIndex, weeks.length - 1);
  const columns = weekColumns(weeks[safeIndex], currentDates, rules);

  return (
    <section>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">Horario</h1>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setWeekIndex(safeIndex - 1)}
            disabled={safeIndex === 0}
            aria-label="Semana anterior"
            className="grid h-11 w-11 place-items-center rounded-lg border border-line bg-surface disabled:opacity-40"
          >
            <Icon name="back" />
          </button>
          <p className="min-w-28 text-center font-bold tabular" aria-live="polite">
            {weekLabel(columns)}
          </p>
          <button
            type="button"
            onClick={() => setWeekIndex(safeIndex + 1)}
            disabled={safeIndex === weeks.length - 1}
            aria-label="Semana siguiente"
            className="grid h-11 w-11 place-items-center rounded-lg border border-line bg-surface disabled:opacity-40"
          >
            <Icon name="next" />
          </button>
          <button
            type="button"
            onClick={() => setWeekIndex(defaultIndex)}
            className="ml-1 h-11 rounded-lg border border-line bg-surface px-3 text-sm font-bold"
          >
            Hoy
          </button>
        </div>
      </header>

      {/* The table scrolls sideways inside its own box; the page itself never scrolls horizontally. */}
      <div className="mt-4 overflow-x-auto rounded-xl border border-line bg-surface">
        <table className="w-full table-fixed border-collapse text-sm">
          <caption className="sr-only">Horario de la semana {weekLabel(columns)}</caption>
          <colgroup>
            <col className="w-[4.5rem]" />
            {columns.map((c) => (
              <col key={c.date} className="w-24 md:w-32" />
            ))}
          </colgroup>
          <thead>
            <tr>
              <th scope="col" className="sticky left-0 z-10 bg-surface p-2 text-left text-xs text-muted">
                Bloque
              </th>
              {columns.map((column) => {
                const day = column.dayId ? findDay(column.dayId) : undefined;
                const isToday = column.date === today;
                const j = column.dayId ? jornadaOf(placements, column.dayId) : undefined;
                const status = j ? STATUS_TEXT[dayStatus(j, logs[j.day.id], today)] : undefined;
                return (
                  <th
                    key={column.date}
                    scope="col"
                    className={`border-l border-line p-2 text-left align-top ${
                      day ? '' : 'bg-off text-off-ink'
                    } ${isToday ? 'shadow-[inset_0_-3px_0_var(--accent)]' : ''}`}
                  >
                    <span className="block font-bold">{capitalizeFirst(formatDateShort(column.date))}</span>
                    <span className="block text-xs font-normal text-muted">
                      {columnSubtitle(column, day)}
                      {column.kind === 'media-jornada' ? ' · media jornada' : ''}
                    </span>
                    {status && (
                      <span
                        className={`mt-1 inline-block rounded px-1.5 text-xs font-bold ${
                          status === 'Completado' ? 'bg-practica text-surface' : 'bg-surface-2 text-ink'
                        }`}
                      >
                        {status}
                      </span>
                    )}
                    {isToday && <span className="sr-only">(hoy)</span>}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {BLOCK_TYPES.map((type) => (
              <tr key={type} className="border-t border-line">
                <th scope="row" className="sticky left-0 z-10 bg-surface p-2 text-left align-top">
                  <span className={`mb-1 block h-1.5 w-6 rounded-full ${BLOCK_STYLES[type].dot}`} aria-hidden />
                  <span className="text-xs font-bold">{BLOCK_TYPE_LABEL[type]}</span>
                </th>
                {columns.map((column) => (
                  <ScheduleCell key={column.date} column={column} type={type} today={today} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Legend />
    </section>
  );
}

function ScheduleCell({ column, type, today }: { column: WeekColumn; type: BlockType; today: string }) {
  const placements = useCalendarStore((s) => s.placements);
  const log = useDayLogStore((s) => (column.dayId ? s.logs[column.dayId] : undefined));
  // Only today's column changes with the clock; a 30 s refresh is plenty for a table.
  const now = useNow(30_000);
  const j = column.dayId ? jornadaOf(placements, column.dayId) : undefined;
  if (!j) {
    return <td className="border-l border-line bg-off" />;
  }
  const day = j.day;
  const done = doneBlockIds(log);
  const timed = jornadaTimeline(j, log, today, localMinutes(now))
    .map((t, i) => ({ ...t, extra: j.blocks[i]?.extra }))
    .filter((t) => t.block.type === type);
  if (timed.length === 0) {
    return <td className="border-l border-line" />;
  }

  return (
    <td className="border-l border-line p-1 align-top">
      {timed.map(({ block, start, end, extra }) => {
        const style = BLOCK_STYLES[block.type];
        const label = `${BLOCK_TYPE_LABEL[block.type]}, ${formatDateLong(column.date)}, ${formatClock(start)} a ${formatClock(
          end,
        )}: ${block.title}`;
        return (
          <Link
            key={block.id}
            to={`/bloque/${day.id}/${block.id}`}
            aria-label={label}
            className={`block min-h-20 rounded-lg border-l-4 p-2 ${style.soft} ${style.bar}`}
          >
            <span className="block text-xs font-bold tabular text-muted">
              {formatClock(start)}–{formatClock(end)}
            </span>
            <span className="mt-0.5 line-clamp-3 block leading-snug [overflow-wrap:anywhere]">{block.title}</span>
            {extra && (
              <span className="mt-1 block text-xs text-muted">
                {capitalizeFirst(extraReasonLabel(extra.reason))} · {findDay(extra.fromDayId)?.label}
              </span>
            )}
            {done.has(block.id) && <span className="mt-1 block text-xs font-bold">Hecho</span>}
          </Link>
        );
      })}
    </td>
  );
}

function Legend() {
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted" aria-label="Leyenda">
      {BLOCK_TYPES.map((type) => (
        <li key={type} className="flex items-center gap-2">
          <span className={`h-3 w-3 rounded-sm ${BLOCK_STYLES[type].dot}`} aria-hidden />
          {BLOCK_TYPE_LABEL[type]}
        </li>
      ))}
      <li className="flex items-center gap-2">
        <span className="h-3 w-3 rounded-sm border border-line bg-off" aria-hidden />
        Libre o descanso
      </li>
    </ul>
  );
}

