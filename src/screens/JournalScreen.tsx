import { useState } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { StoredAudio } from '../components/StoredAudio';
import { StoredImage } from '../components/StoredImage';
import { btn, card, input } from '../components/ui';
import { findDay } from '../data/plan';
import { errorToCard, errorTopics, filterErrors, weeklySummary, type ErrorEntry } from '../domain/journal';
import { currentDatesOf } from '../domain/reschedule';
import { formatDateShort, formatDuration, startOfWeek, addDays } from '../domain/time';
import { planWeeks } from '../domain/weekView';
import { useToday } from '../hooks/useToday';
import { useCalendarStore } from '../store/calendarStore';
import { useCardsStore } from '../store/cardsStore';
import { useClosureStore } from '../store/closureStore';
import { useDayLogStore } from '../store/dayLogStore';
import { useJournalStore } from '../store/journalStore';

type Tab = 'diario' | 'errores' | 'semana';
const TABS: { id: Tab; label: string }[] = [
  { id: 'diario', label: 'Diario' },
  { id: 'errores', label: 'Errores' },
  { id: 'semana', label: 'Semana' },
];

export function JournalScreen() {
  const [tab, setTab] = useState<Tab>('diario');
  return (
    <section className="mx-auto max-w-2xl">
      <Link to="/mas" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent">
        <Icon name="back" className="h-5 w-5" />
        Más
      </Link>
      <h1 className="mt-1 text-2xl font-bold">Diario y errores</h1>
      <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1" role="tablist" aria-label="Secciones">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`min-h-11 rounded-lg text-sm font-bold ${tab === t.id ? 'bg-surface shadow-sm' : 'text-muted'}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-4" role="tabpanel">
        {tab === 'diario' && <Diary />}
        {tab === 'errores' && <ErrorLog />}
        {tab === 'semana' && <Weekly />}
      </div>
    </section>
  );
}

// --- Learning journal -------------------------------------------------------

function Diary() {
  const closures = useClosureStore((s) => s.closures);
  const list = Object.values(closures).sort((a, b) => b.closedAt.localeCompare(a.closedAt));
  if (list.length === 0) {
    return <p className="text-muted">Aún no hay cierres. Aparecerán aquí cuando cierres tu primer día.</p>;
  }
  return (
    <ol className="space-y-4">
      {list.map((c) => {
        const day = findDay(c.dayId);
        return (
          <li key={c.dayId} className={card}>
            <h2 className="text-lg font-bold">{day?.label}</h2>
            <p className="text-sm text-muted">
              Cerrado el {new Date(c.closedAt).toLocaleString('es-DO', { dateStyle: 'full', timeStyle: 'short' })}
            </p>
            <p className="mt-2 text-sm">
              Energía <strong>{c.energy}/5</strong> · Enfoque <strong>{c.focusHours} h</strong>
            </p>
            {c.englishLine && (
              <p className="mt-2 italic" lang="en">
                “{c.englishLine}”
              </p>
            )}

            <details className="mt-3">
              <summary className="min-h-11 cursor-pointer py-2 font-bold">Preguntas guía</summary>
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                {c.questions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ol>
            </details>

            {c.text && (
              <div className="mt-3">
                <h3 className="font-bold">Lo que escribí</h3>
                <p className="mt-1 whitespace-pre-wrap">{c.text}</p>
              </div>
            )}
            {c.audioIds.length > 0 && (
              <div className="mt-3 space-y-2">
                <h3 className="font-bold">Lo que dije</h3>
                {c.audioIds.map((id, i) => (
                  <StoredAudio key={id} audioId={id} label={`${day?.label}, grabación ${i + 1}`} />
                ))}
                {c.transcript && <p className="whitespace-pre-wrap text-sm text-muted">{c.transcript}</p>}
              </div>
            )}
            {c.pageIds.length > 0 && (
              <div className="mt-3 space-y-2">
                <h3 className="font-bold">Lo que escribí a mano</h3>
                {c.pageIds.map((id, i) => (
                  <StoredImage key={id} imageId={id} alt={`${day?.label}, página ${i + 1} escrita a mano`} />
                ))}
              </div>
            )}

            <div className="mt-3">
              <h3 className="font-bold">Autoevaluación</h3>
              <ul className="mt-1 space-y-1 text-sm">
                {c.ratings.map((r) => (
                  <li key={r.blockId} className="flex justify-between gap-3">
                    <span>{r.title}</span>
                    <strong className={r.rating <= 2 ? 'text-proyecto' : ''}>{r.rating}/5</strong>
                  </li>
                ))}
              </ul>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

// --- Error log --------------------------------------------------------------

function ErrorLog() {
  const today = useToday();
  const { errors, addError, removeError } = useJournalStore();
  const addCard = useCardsStore((s) => s.add);
  const [topic, setTopic] = useState('');
  const [form, setForm] = useState({ date: today, topic: '', whatFailed: '', cause: '', fix: '' });
  const [converted, setConverted] = useState<string[]>([]);
  const topics = errorTopics(errors);
  const list = filterErrors(errors, topic);
  const valid = form.topic.trim() && form.whatFailed.trim();

  const field = (key: keyof typeof form, label: string, multiline = false) => (
    <label className="block">
      <span className="font-bold">{label}</span>
      {multiline ? (
        <textarea
          rows={2}
          className={`${input} mt-1 w-full py-2`}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        />
      ) : (
        <input
          className={`${input} mt-1 w-full`}
          type={key === 'date' ? 'date' : 'text'}
          list={key === 'topic' ? 'error-topics' : undefined}
          value={form[key]}
          onChange={(e) => setForm({ ...form, [key]: e.target.value })}
        />
      )}
    </label>
  );

  return (
    <div>
      <form
        className={`${card} space-y-3`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return;
          addError({ ...form, topic: form.topic.trim() });
          setForm({ date: today, topic: form.topic, whatFailed: '', cause: '', fix: '' });
        }}
      >
        <h2 className="text-lg font-bold">Nuevo error</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {field('date', 'Fecha')}
          {field('topic', 'Tema')}
        </div>
        <datalist id="error-topics">
          {topics.map((t) => (
            <option key={t} value={t} />
          ))}
        </datalist>
        {field('whatFailed', 'Qué falló', true)}
        {field('cause', 'Causa', true)}
        {field('fix', 'Cómo se arregló', true)}
        <button type="submit" className={btn.secondary} disabled={!valid}>
          Guardar error
        </button>
      </form>

      <div className="mt-6 flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Registro ({list.length})</h2>
        <label>
          <span className="sr-only">Filtrar por tema</span>
          <select className={input} value={topic} onChange={(e) => setTopic(e.target.value)}>
            <option value="">Todos los temas</option>
            {topics.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </label>
      </div>
      {list.length === 0 && <p className="mt-2 text-muted">Sin errores registrados.</p>}
      <ul className="mt-3 space-y-3">
        {list.map((e) => (
          <ErrorRow
            key={e.id}
            entry={e}
            converted={converted.includes(e.id)}
            onConvert={() => {
              const c = errorToCard(e);
              addCard(c.front, c.back);
              setConverted((ids) => [...ids, e.id]);
            }}
            onRemove={() => removeError(e.id)}
          />
        ))}
      </ul>
    </div>
  );
}

function ErrorRow({
  entry,
  converted,
  onConvert,
  onRemove,
}: {
  entry: ErrorEntry;
  converted: boolean;
  onConvert: () => void;
  onRemove: () => void;
}) {
  return (
    <li className={card}>
      <p className="text-sm text-muted">
        {formatDateShort(entry.date)} · {entry.topic}
      </p>
      <p className="mt-1 font-bold">{entry.whatFailed}</p>
      {entry.cause && (
        <p className="mt-1 text-sm">
          <span className="text-muted">Causa: </span>
          {entry.cause}
        </p>
      )}
      {entry.fix && (
        <p className="mt-1 text-sm">
          <span className="text-muted">Arreglo: </span>
          {entry.fix}
        </p>
      )}
      <div className="mt-2 flex gap-2">
        <button type="button" className={btn.small} onClick={onConvert} disabled={converted}>
          {converted ? 'Tarjeta creada' : 'Convertir en tarjeta'}
        </button>
        <button type="button" className={btn.small} onClick={onRemove}>
          Borrar
        </button>
      </div>
    </li>
  );
}

// --- Weekly view ------------------------------------------------------------

function Weekly() {
  const today = useToday();
  const placements = useCalendarStore((s) => s.placements);
  const deadline = useCalendarStore((s) => s.deadline);
  const logs = useDayLogStore((s) => s.logs);
  const closures = useClosureStore((s) => s.closures);
  const errors = useJournalStore((s) => s.errors);
  const currentWeek = startOfWeek(today);
  const weeks = planWeeks(currentDatesOf(placements), deadline).filter((w) => w <= currentWeek).reverse();

  if (weeks.length === 0) return <p className="text-muted">El plan aún no empieza.</p>;

  return (
    <ul className="space-y-3">
      {weeks.map((week) => {
        const s = weeklySummary(week, placements, logs, closures, errors);
        return (
          <li key={week} className={card}>
            <h2 className="font-bold">
              Semana del {formatDateShort(week)} al {formatDateShort(addDays(week, 6))}
            </h2>
            <dl className="mt-2 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-muted">Horas reales</dt>
                <dd className="text-lg font-bold">{formatDuration(s.realMinutes)}</dd>
              </div>
              <div>
                <dt className="text-muted">Pomodoro</dt>
                <dd className="text-lg font-bold">{formatDuration(s.focusMinutes)}</dd>
              </div>
              <div>
                <dt className="text-muted">Energía media</dt>
                <dd className="text-lg font-bold">{s.averageEnergy !== undefined ? `${s.averageEnergy}/5` : '—'}</dd>
              </div>
              <div>
                <dt className="text-muted">Días cerrados</dt>
                <dd className="text-lg font-bold">{s.closures}</dd>
              </div>
            </dl>
            <div className="mt-3 text-sm">
              <p className="font-bold">Temas más débiles</p>
              {s.weakTopics.length === 0 && s.errorTopics.length === 0 ? (
                <p className="text-muted">Sin datos todavía.</p>
              ) : (
                <ul className="mt-1 list-disc pl-5">
                  {s.weakTopics.map((w) => (
                    <li key={w.title}>
                      {w.title} (autoevaluación {w.rating}/5)
                    </li>
                  ))}
                  {s.errorTopics.map((e) => (
                    <li key={e.topic}>
                      {e.topic} ({e.count} error{e.count === 1 ? '' : 'es'})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
