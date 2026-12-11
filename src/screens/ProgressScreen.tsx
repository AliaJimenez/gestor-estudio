import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { card } from '../components/ui';
import { dayStatus, jornadaOf } from '../domain/jornada';
import { placedDays } from '../domain/reschedule';
import {
  allActiveDates,
  computeStreak,
  phaseProgress,
  realBlockMinutes,
  totalFocusMinutes,
  totalProgress,
  type Progress,
} from '../domain/stats';
import { formatDuration } from '../domain/time';
import { useToday } from '../hooks/useToday';
import { useCalendarStore } from '../store/calendarStore';
import { useDayLogStore } from '../store/dayLogStore';
import { FINAL_CHECKLIST } from '../data/finalChecklist';
import { dueCards } from '../domain/sm2';
import { useCardsStore } from '../store/cardsStore';
import { useJournalStore } from '../store/journalStore';
import { useMockStore } from '../store/mockStore';

const percent = (p: Progress) => (p.blocksTotal === 0 ? 0 : Math.round((p.blocksDone / p.blocksTotal) * 100));

export function ProgressScreen() {
  const today = useToday();
  const logs = useDayLogStore((s) => s.logs);
  const placements = useCalendarStore((s) => s.placements);
  const rules = useCalendarStore((s) => s.rules);

  const total = totalProgress(logs);
  const phases = phaseProgress(logs);
  const focus = totalFocusMinutes(logs);
  const blockTime = placedDays(placements).reduce((sum, p) => {
    const j = jornadaOf(placements, p.dayId);
    return j ? sum + realBlockMinutes(j, logs[p.dayId]) : sum;
  }, 0);
  const streak = computeStreak(allActiveDates(logs), today, rules);
  const toValidate = placedDays(placements).filter((p) => {
    const j = jornadaOf(placements, p.dayId);
    return j && dayStatus(j, logs[p.dayId], today) === 'pendiente-validar';
  }).length;

  return (
    <section className="mx-auto max-w-2xl">
      <Link to="/mas" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent">
        <Icon name="back" className="h-5 w-5" />
        Más
      </Link>
      <h1 className="mt-1 text-2xl font-bold">Progreso</h1>

      <div className={`${card} mt-4`}>
        <p className="text-muted">Avance total (bloques terminados)</p>
        <p className="text-5xl font-bold tabular">{percent(total)}%</p>
        <Bar value={percent(total)} label="Avance total" />
        <p className="mt-2 text-sm text-muted">
          {total.blocksDone} de {total.blocksTotal} bloques · {total.daysClosed} de {total.daysTotal} jornadas completadas
          {toValidate > 0 && ` · ${toValidate} pendiente${toValidate === 1 ? '' : 's'} de cierre`}
        </p>
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3">
        <Stat term="Racha" value={`${streak} ${streak === 1 ? 'día' : 'días'}`} hint="Días de estudio seguidos con actividad" />
        <Stat term="Jornadas completadas" value={`${total.daysClosed}`} hint="Solo cuentan con el cierre del día" />
        <Stat term="Tiempo en bloques" value={formatDuration(blockTime)} hint="De «empecé» a «terminé», sin pausas" />
        <Stat term="Enfoque con Pomodoro" value={formatDuration(focus)} hint="Minutos de enfoque medidos" />
      </dl>

      <h2 className="mt-8 mb-2 text-lg font-bold">Por fase</h2>
      <ul className="space-y-3">
        {phases.map(({ id, title, progress }) => (
          <li key={id} className={card}>
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-bold">{title}</p>
              <p className="font-bold tabular">{percent(progress)}%</p>
            </div>
            <Bar value={percent(progress)} label={`Avance de ${title}`} />
            <p className="mt-1 text-sm text-muted">
              {progress.blocksDone} de {progress.blocksTotal} bloques · {progress.daysClosed} de {progress.daysTotal} jornadas
            </p>
          </li>
        ))}
      </ul>

      <FinalChecklist />
    </section>
  );
}

function FinalChecklist() {
  const { checklist, toggleCheck } = useJournalStore();
  const attempts = useMockStore((s) => s.attempts);
  const cards = useCardsStore((s) => s.cards);
  const today = useToday();
  const done = FINAL_CHECKLIST.filter((i) => checklist[i.id]).length;
  const fullSessions = new Set(attempts.filter((a) => a.sessionId).map((a) => a.sessionId)).size;
  const english = attempts.filter((a) => a.category === 'ingles').length;
  const due = dueCards(cards, today).length;
  // Hints from data the app already has, so you can check items with evidence.
  const hints: Record<string, string> = {
    'mock-tech': `${attempts.filter((a) => a.category === 'tecnica').length} respuestas técnicas grabadas · ${fullSessions} simulacros completos`,
    'mock-en': `${english} respuestas en inglés grabadas`,
    cards: due === 0 ? 'Hoy no tienes tarjetas pendientes' : `${due} tarjetas pendientes hoy`,
  };

  return (
    <section className="mt-8">
      <h2 className="mb-1 text-lg font-bold">Lista final de preparación</h2>
      <p className="mb-3 text-sm text-muted">
        {done} de {FINAL_CHECKLIST.length} listos
      </p>
      <ul className="space-y-2">
        {FINAL_CHECKLIST.map((item) => (
          <li key={item.id}>
            <label className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-3">
              <input
                type="checkbox"
                className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--accent)]"
                checked={!!checklist[item.id]}
                onChange={() => toggleCheck(item.id)}
              />
              <span>
                <span className={checklist[item.id] ? 'text-muted line-through' : ''}>{item.text}</span>
                {hints[item.id] && <span className="block text-xs text-muted">{hints[item.id]}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="mt-2 h-3 overflow-hidden rounded-full bg-surface-2"
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className="h-full rounded-full bg-accent" style={{ width: `${value}%` }} />
    </div>
  );
}

function Stat({ term, value, hint }: { term: string; value: string; hint: string }) {
  return (
    <div className={card}>
      <dt className="text-sm text-muted">{term}</dt>
      <dd className="text-2xl font-bold tabular">{value}</dd>
      <dd className="mt-1 text-xs text-muted">{hint}</dd>
    </div>
  );
}
