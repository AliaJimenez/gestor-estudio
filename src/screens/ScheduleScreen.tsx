import { useState, type ReactNode } from 'react';
import { BLOCK_STYLES } from '../components/blockStyles';
import { agendaRange, toAgendaBlocks, type AgendaBlock } from '../components/agenda';
import { DayTrack, HourAxis } from '../components/DayAgenda';
import { Icon } from '../components/Icon';
import type { IsoDate } from '../data/types';
import { BLOCK_TYPE_LABEL, BLOCK_TYPES } from '../domain/blocks';
import { dateKind, type DateKind } from '../domain/calendar';
import { dayStatus, jornadaOf, type DayStatus, type Jornada } from '../domain/jornada';
import { currentDatesOf, dayOnDate } from '../domain/reschedule';
import { addDays, capitalizeFirst, formatDateLong, formatDateShort, localMinutes, startOfWeek } from '../domain/time';
import { planWeeks, weekColumns } from '../domain/weekView';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { useNow } from '../hooks/useNow';
import { useToday } from '../hooks/useToday';
import { useCalendarStore } from '../store/calendarStore';
import { useDayLogStore } from '../store/dayLogStore';

/*
 * Horario: a week of study as an agenda.
 *   Phone: a strip with the 7 days of the week; the selected day is drawn below with real hours.
 *   Wide screens: the week's days side by side, sharing the same hour axis.
 */

const STATUS_TEXT: Partial<Record<DayStatus, string>> = {
  completado: 'Completado',
  'pendiente-validar': 'Falta el cierre',
  pendiente: 'Pendiente',
};

const WEEKDAY_SHORT = ['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'];

/** "14 dic – 20 dic" */
function weekLabel(monday: IsoDate): string {
  const part = (d: IsoDate) => formatDateShort(d).split(' ').slice(1).join(' ');
  return `${part(monday)} – ${part(addDays(monday, 6))}`;
}

function restLabel(kind: DateKind): string {
  if (kind === 'libre') return 'Libre';
  if (kind === 'fin-de-semana') return 'Descanso';
  return 'Sin jornada';
}

interface DayInfo {
  date: IsoDate;
  kind: DateKind;
  jornada?: Jornada;
  blocks: AgendaBlock[];
  status?: string;
}

export function ScheduleScreen() {
  const today = useToday();
  const now = useNow(30_000);
  const nowMin = localMinutes(now);
  const wide = useMediaQuery('(min-width: 768px)');
  const placements = useCalendarStore((s) => s.placements);
  const rules = useCalendarStore((s) => s.rules);
  const deadline = useCalendarStore((s) => s.deadline);
  const logs = useDayLogStore((s) => s.logs);
  const currentDates = currentDatesOf(placements);
  const weeks = planWeeks(currentDates, deadline);

  const defaultWeek = Math.max(0, weeks.indexOf(startOfWeek(today)));
  const [weekIndex, setWeekIndex] = useState(defaultWeek);
  const safeIndex = Math.min(weekIndex, weeks.length - 1);
  const monday = weeks[safeIndex];

  const dayInfo = (date: IsoDate): DayInfo => {
    const dayId = dayOnDate(placements, date);
    const jornada = dayId ? jornadaOf(placements, dayId) : undefined;
    return {
      date,
      kind: dateKind(date, rules),
      jornada,
      blocks: jornada ? toAgendaBlocks(jornada, logs[jornada.day.id], today, nowMin) : [],
      status: jornada ? STATUS_TEXT[dayStatus(jornada, logs[jornada.day.id], today)] : undefined,
    };
  };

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
            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface disabled:opacity-40"
          >
            <Icon name="back" className="h-5 w-5" />
          </button>
          <p className="min-w-32 text-center font-bold tabular" aria-live="polite">
            {weekLabel(monday)}
          </p>
          <button
            type="button"
            onClick={() => setWeekIndex(safeIndex + 1)}
            disabled={safeIndex === weeks.length - 1}
            aria-label="Semana siguiente"
            className="grid h-11 w-11 place-items-center rounded-full border border-line bg-surface disabled:opacity-40"
          >
            <Icon name="next" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setWeekIndex(defaultWeek)}
            className="ml-1 h-11 rounded-full border border-line bg-surface px-4 text-sm font-bold"
          >
            Hoy
          </button>
        </div>
      </header>

      {wide ? (
        <WeekView
          days={weekColumns(monday, currentDates, rules).map((c) => dayInfo(c.date))}
          today={today}
          nowMin={nowMin}
        />
      ) : (
        // key: a new week starts again on its default day
        <PhoneView key={monday} monday={monday} dayInfo={dayInfo} today={today} nowMin={nowMin} />
      )}

      <Legend />
    </section>
  );
}

/** Phone: 7-day strip + the selected day as an agenda. */
function PhoneView({
  monday,
  dayInfo,
  today,
  nowMin,
}: {
  monday: IsoDate;
  dayInfo: (date: IsoDate) => DayInfo;
  today: IsoDate;
  nowMin: number;
}) {
  const days = Array.from({ length: 7 }, (_, i) => dayInfo(addDays(monday, i)));
  // Start on today if it is in this week, otherwise on the week's first jornada.
  const initial = days.find((d) => d.date === today)?.date ?? days.find((d) => d.jornada)?.date ?? monday;
  const [selected, setSelected] = useState(initial);
  const day = days.find((d) => d.date === selected) ?? days[0];
  const range = agendaRange([day.blocks]);
  const pxPerMin = 1.1;

  return (
    <div className="mt-4">
      <div className="grid grid-cols-7 gap-1" role="tablist" aria-label="Días de la semana">
        {days.map((d, i) => {
          const isSelected = d.date === selected;
          const dayNumber = Number(d.date.slice(8));
          const description = d.jornada ? d.jornada.day.label : restLabel(d.kind).toLowerCase();
          return (
            <button
              key={d.date}
              type="button"
              role="tab"
              aria-selected={isSelected}
              aria-label={`${capitalizeFirst(formatDateLong(d.date))}, ${description}`}
              onClick={() => setSelected(d.date)}
              className={`flex min-h-16 flex-col items-center justify-center rounded-2xl text-xs ${
                isSelected ? 'bg-accent text-accent-ink' : d.jornada ? 'text-muted' : 'text-off-ink opacity-60'
              } ${d.date === today && !isSelected ? 'ring-1 ring-accent' : ''}`}
            >
              {WEEKDAY_SHORT[i]}
              <span className={`font-display text-lg font-bold tabular ${isSelected ? '' : 'text-ink'}`}>
                {dayNumber}
              </span>
              <span
                className={`mt-0.5 h-1.5 w-1.5 rounded-full ${
                  d.jornada ? (isSelected ? 'bg-accent-ink' : 'bg-accent') : 'bg-transparent'
                }`}
                aria-hidden
              />
            </button>
          );
        })}
      </div>

      <div className="mt-5" role="tabpanel">
        <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-xl font-bold">{day.jornada ? day.jornada.day.label : restLabel(day.kind)}</h2>
          <p className="text-sm text-muted">{capitalizeFirst(formatDateLong(day.date))}</p>
          {day.kind === 'media-jornada' && <Chip>Media jornada</Chip>}
          {day.status && <Chip strong={day.status === 'Completado'}>{day.status}</Chip>}
        </div>

        {day.jornada ? (
          <div className="flex rounded-2xl border border-line bg-surface py-4 pr-3">
            <HourAxis range={range} pxPerMin={pxPerMin} />
            <DayTrack
              dayId={day.jornada.day.id}
              date={day.date}
              blocks={day.blocks}
              range={range}
              pxPerMin={pxPerMin}
              currentIndex={day.date === today ? currentIndexOf(day.blocks, nowMin) : null}
              nowMin={day.date === today ? nowMin : undefined}
            />
          </div>
        ) : (
          <p className="rounded-2xl bg-off p-6 text-center text-off-ink">
            {day.kind === 'estudio' ? 'No hay jornada este día.' : 'Día sin estudio. Descansa.'}
          </p>
        )}
      </div>
    </div>
  );
}

/** Wide screens: the week's days side by side, one hour axis. */
function WeekView({ days, today, nowMin }: { days: DayInfo[]; today: IsoDate; nowMin: number }) {
  const range = agendaRange(days.map((d) => d.blocks));
  const pxPerMin = 1;
  return (
    <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-surface p-4">
      <div className="flex min-w-[40rem]">
        <div className="w-12 shrink-0" />
        {days.map((d) => (
          <div key={d.date} className="min-w-0 flex-1 px-2 pb-3">
            <p className={`font-bold ${d.date === today ? 'text-accent' : ''}`}>
              {capitalizeFirst(formatDateShort(d.date))}
              {d.date === today && <span className="sr-only"> (hoy)</span>}
            </p>
            <p className="text-xs text-muted">
              {d.jornada ? d.jornada.day.label : restLabel(d.kind)}
              {d.kind === 'media-jornada' && ' · media jornada'}
            </p>
            {d.status && (
              <span className="mt-1 inline-block">
                <Chip strong={d.status === 'Completado'}>{d.status}</Chip>
              </span>
            )}
          </div>
        ))}
      </div>
      <div className="flex min-w-[40rem]">
        <HourAxis range={range} pxPerMin={pxPerMin} />
        {days.map((d) =>
          d.jornada ? (
            <DayTrack
              key={d.date}
              dayId={d.jornada.day.id}
              date={d.date}
              blocks={d.blocks}
              range={range}
              pxPerMin={pxPerMin}
              compact
              currentIndex={d.date === today ? currentIndexOf(d.blocks, nowMin) : null}
              nowMin={d.date === today ? nowMin : undefined}
            />
          ) : (
            <div
              key={d.date}
              className="relative min-w-0 flex-1 border-l border-line bg-off"
              style={{ height: (range.end - range.start) * pxPerMin }}
            >
              <span className="absolute inset-x-0 top-1/3 text-center text-sm text-off-ink">{restLabel(d.kind)}</span>
            </div>
          ),
        )}
      </div>
    </div>
  );
}

/** The block happening now (for the highlight), only while it is not marked done. */
function currentIndexOf(blocks: readonly AgendaBlock[], nowMin: number): number | null {
  const i = blocks.findIndex((b) => !b.done && b.start <= nowMin && nowMin < b.end);
  return i >= 0 ? i : null;
}

function Chip({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
        strong ? 'bg-practica-soft text-practica' : 'bg-surface-2 text-muted'
      }`}
    >
      {children}
    </span>
  );
}

function Legend() {
  return (
    <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted" aria-label="Leyenda">
      {BLOCK_TYPES.map((type) => (
        <li key={type} className="flex items-center gap-2">
          <span className={`h-3 w-3 rounded-full ${BLOCK_STYLES[type].dot}`} aria-hidden />
          {BLOCK_TYPE_LABEL[type]}
        </li>
      ))}
    </ul>
  );
}
