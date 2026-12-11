import { Link } from 'react-router';
import { findDay } from '../data/plan';
import type { IsoDate } from '../data/types';
import { BLOCK_TYPE_LABEL, extraReasonLabel } from '../domain/blocks';
import { hourMarks, type AgendaBlock, type TimeRange } from './agenda';
import { formatClock, formatDateLong } from '../domain/time';
import { BLOCK_STYLES } from './blockStyles';

/*
 * A day drawn as an agenda: each block is as tall as it lasts, so breaks and lunch
 * show as gaps. Used by Horario (one day on phones, a week on wide screens) and by Hoy.
 */

/** Hour labels down the left side; aligned with the tracks that use the same range and scale. */
export function HourAxis({ range, pxPerMin }: { range: TimeRange; pxPerMin: number }) {
  return (
    <div className="relative w-12 shrink-0" style={{ height: (range.end - range.start) * pxPerMin }} aria-hidden>
      {hourMarks(range).map((m) => (
        <span
          key={m}
          className="absolute right-2 -translate-y-1/2 text-xs text-muted tabular"
          style={{ top: (m - range.start) * pxPerMin }}
        >
          {formatClock(m)}
        </span>
      ))}
    </div>
  );
}

interface DayTrackProps {
  dayId: string;
  date: IsoDate;
  blocks: readonly AgendaBlock[];
  range: TimeRange;
  pxPerMin: number;
  /** Index of the block in progress (highlighted). */
  currentIndex?: number | null;
  /** Minutes since midnight; draws the "now" line when inside the range. */
  nowMin?: number;
  /** Narrow columns (week view): smaller text, no break labels. */
  compact?: boolean;
}

export function DayTrack({ dayId, date, blocks, range, pxPerMin, currentIndex, nowMin, compact = false }: DayTrackProps) {
  const height = (range.end - range.start) * pxPerMin;
  const y = (m: number) => (m - range.start) * pxPerMin;

  return (
    <div className="relative min-w-0 flex-1 border-l border-line" style={{ height }}>
      {hourMarks(range).map((m) => (
        <div key={m} className="absolute inset-x-0 border-t border-dashed border-line" style={{ top: y(m) }} aria-hidden />
      ))}

      {blocks.map((b, i) => {
        const style = BLOCK_STYLES[b.block.type];
        const h = (b.end - b.start) * pxPerMin;
        const short = h < (compact ? 52 : 46);
        const isCurrent = currentIndex === i;
        const time = `${formatClock(b.start)}–${formatClock(b.end)}`;
        const label = `${BLOCK_TYPE_LABEL[b.block.type]}, ${formatDateLong(date)}, ${formatClock(b.start)} a ${formatClock(b.end)}: ${b.block.title}`;
        const breakH = (b.breakEnd - b.end) * pxPerMin;
        return (
          <div key={b.block.id}>
            <Link
              to={`/bloque/${dayId}/${b.block.id}`}
              aria-label={label}
              aria-current={isCurrent ? 'step' : undefined}
              className={`absolute overflow-hidden rounded-xl ${style.soft} ${style.text} ${
                compact ? 'left-1 right-1 px-2 py-1' : 'left-2 right-0 px-3 py-1.5'
              } ${isCurrent ? 'ring-2 ring-accent ring-offset-2 ring-offset-bg' : ''} ${b.done ? 'opacity-60' : ''}`}
              style={{ top: y(b.start) + 1, height: Math.max(h - 2, 18) }}
            >
              {short ? (
                <span className="flex h-full items-center gap-2 text-xs font-bold">
                  <span className="truncate">{b.block.title}</span>
                  {!compact && <span className="shrink-0 font-normal tabular opacity-80">{time}</span>}
                </span>
              ) : (
                <span className="block">
                  {!compact && (
                    <span className="block text-[0.7rem] font-bold uppercase tracking-wider opacity-80">
                      {BLOCK_TYPE_LABEL[b.block.type]}
                      {b.done && ' · hecho'}
                      {isCurrent && !b.done && ' · ahora'}
                    </span>
                  )}
                  <span
                    className={`block font-bold leading-snug [overflow-wrap:anywhere] ${compact ? 'text-xs' : 'text-sm'}`}
                  >
                    {b.block.title}
                  </span>
                  <span className={`block tabular opacity-80 ${compact ? 'text-[0.7rem]' : 'text-xs'}`}>{time}</span>
                  {b.extra && !compact && (
                    <span className="block text-xs opacity-80">
                      {extraReasonLabel(b.extra.reason)} de {findDay(b.extra.fromDayId)?.label}
                    </span>
                  )}
                </span>
              )}
            </Link>
            {!compact && b.breakEnd > b.end && breakH >= 16 && i < blocks.length - 1 && (
              <div
                className="absolute left-4 flex items-center text-xs text-muted"
                style={{ top: y(b.end), height: breakH }}
              >
                {b.breakEnd - b.end >= 45 ? 'Almuerzo' : 'Pausa'} {b.breakEnd - b.end} min
              </div>
            )}
          </div>
        );
      })}

      {nowMin !== undefined && nowMin >= range.start && nowMin <= range.end && (
        <div className="absolute -left-1.5 right-0 h-0.5 bg-now" style={{ top: y(nowMin) }} aria-hidden>
          <span className="absolute -top-1 left-0 h-2.5 w-2.5 rounded-full bg-now" />
        </div>
      )}
    </div>
  );
}
