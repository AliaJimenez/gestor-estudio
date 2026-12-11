import { useState } from 'react';
import { Link } from 'react-router';
import { BLOCK_STYLES } from '../components/blockStyles';
import { Icon } from '../components/Icon';
import { findDay } from '../data/plan';
import type { BlockType, Day } from '../data/types';
import { BLOCK_TYPE_LABEL, BLOCK_TYPES } from '../domain/blocks';
import { plannedSchedule } from '../domain/schedule';
import { formatClock, formatDateLong, formatDateShort, startOfWeek } from '../domain/time';
import { planWeeks, weekColumns, type WeekColumn } from '../domain/weekView';
import { useToday } from '../hooks/useToday';
import { useCalendarStore } from '../store/calendarStore';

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
  const currentDates = useCalendarStore((s) => s.currentDates);
  const weeks = planWeeks(currentDates);

  const todayWeek = startOfWeek(today);
  const defaultIndex = Math.max(0, weeks.indexOf(todayWeek));
  const [weekIndex, setWeekIndex] = useState(defaultIndex);
  const safeIndex = Math.min(weekIndex, weeks.length - 1);
  const columns = weekColumns(weeks[safeIndex], currentDates);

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
            <col className="w-20" />
            {columns.map((c) => (
              <col key={c.date} className="w-28" />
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
                return (
                  <th
                    key={column.date}
                    scope="col"
                    className={`border-l border-line p-2 text-left align-top ${
                      day ? '' : 'bg-off text-off-ink'
                    } ${isToday ? 'shadow-[inset_0_-3px_0_var(--accent)]' : ''}`}
                  >
                    <span className="block font-bold capitalize">{formatDateShort(column.date)}</span>
                    <span className="block text-xs font-normal text-muted">
                      {columnSubtitle(column, day)}
                      {column.kind === 'media-jornada' ? ' · media jornada' : ''}
                    </span>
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
                  <ScheduleCell key={column.date} column={column} type={type} />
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

function ScheduleCell({ column, type }: { column: WeekColumn; type: BlockType }) {
  const day = column.dayId ? findDay(column.dayId) : undefined;
  if (!day) {
    return <td className="border-l border-line bg-off" />;
  }

  const timed = plannedSchedule(day).filter((t) => t.block.type === type);
  if (timed.length === 0) {
    return <td className="border-l border-line" />;
  }

  return (
    <td className="border-l border-line p-1 align-top">
      {timed.map(({ block, start, end }) => {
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
            <span className="mt-0.5 line-clamp-3 block leading-snug">{block.title}</span>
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

