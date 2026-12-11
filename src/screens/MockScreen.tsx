import { useState } from 'react';
import { AnswerFlow } from '../components/AnswerFlow';
import { StoredAudio } from '../components/StoredAudio';
import { btn, card, input } from '../components/ui';
import { CATEGORY_LABEL, type Question, type QuestionCategory } from '../data/questionBank';
import {
  CRITERIA,
  FULL_SESSION_MINUTES,
  FULL_SESSION_QUESTIONS,
  formatSeconds,
  fullSession,
  mockProgress,
  pickQuestion,
  rubricAverage,
  type MockAttempt,
} from '../domain/mock';
import { useNow } from '../hooks/useNow';
import { useMockStore } from '../store/mockStore';

type Tab = 'practicar' | 'banco' | 'historial';
const TABS: { id: Tab; label: string }[] = [
  { id: 'practicar', label: 'Practicar' },
  { id: 'banco', label: 'Banco de preguntas' },
  { id: 'historial', label: 'Historial' },
];
const CATEGORIES = Object.keys(CATEGORY_LABEL) as QuestionCategory[];

export function MockScreen() {
  const [tab, setTab] = useState<Tab>('practicar');
  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Simulacro</h1>
      <div className="mt-3 flex gap-1 overflow-x-auto rounded-xl bg-surface-2 p-1" role="tablist" aria-label="Secciones del simulacro">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`min-h-11 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-bold ${
              tab === t.id ? 'bg-surface text-ink shadow-sm' : 'text-muted'
            }`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-4" role="tabpanel">
        {tab === 'practicar' && <Practice />}
        {tab === 'banco' && <QuestionBank />}
        {tab === 'historial' && <History />}
      </div>
    </section>
  );
}

// --- Practice ---------------------------------------------------------------

function Practice() {
  const { questions, attempts, saveAttempt } = useMockStore();
  const [category, setCategory] = useState<QuestionCategory | 'todas'>('todas');
  const [question, setQuestion] = useState<Question | null>(null);
  const [full, setFull] = useState(false);
  const [lastSaved, setLastSaved] = useState<MockAttempt | null>(null);

  if (full) return <FullSession onExit={() => setFull(false)} />;

  const draw = () => {
    const recent = attempts.slice(-10).map((a) => a.questionId);
    setQuestion(pickQuestion(questions, category, recent) ?? null);
    setLastSaved(null);
  };

  return (
    <div className="space-y-4">
      <div className={card}>
        <p className="font-bold">Una pregunta</p>
        <div className="mt-2 flex flex-wrap gap-2" role="radiogroup" aria-label="Categoría">
          {(['todas', ...CATEGORIES] as const).map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={category === c}
              className={`${btn.small} ${category === c ? 'border-accent bg-accent text-accent-ink' : ''}`}
              onClick={() => setCategory(c)}
            >
              {c === 'todas' ? 'Todas' : CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
        <button type="button" className={`${btn.primary} mt-4 w-full`} onClick={draw}>
          {question ? 'Sortear otra pregunta' : 'Sortear pregunta'}
        </button>
      </div>

      {lastSaved && (
        <p role="status" className="rounded-xl bg-practica-soft p-3 font-bold">
          Guardado. Promedio: {rubricAverage(lastSaved.rubric).toFixed(1)} de 5.
        </p>
      )}

      {question && !lastSaved && (
        <AnswerFlow
          key={question.id}
          question={question}
          onSaved={(attempt) => {
            saveAttempt(attempt);
            setLastSaved(attempt);
          }}
        />
      )}

      <div className={card}>
        <p className="font-bold">Simulacro completo</p>
        <p className="mt-1 text-sm text-muted">
          {FULL_SESSION_QUESTIONS} preguntas seguidas en {FULL_SESSION_MINUTES} minutos: comportamiento, técnicas e inglés.
        </p>
        <button type="button" className={`${btn.secondary} mt-3 w-full`} onClick={() => setFull(true)}>
          Empezar simulacro de {FULL_SESSION_MINUTES} minutos
        </button>
      </div>
    </div>
  );
}

function FullSession({ onExit }: { onExit: () => void }) {
  const { questions, saveAttempt } = useMockStore();
  const [session] = useState(() => ({
    id: crypto.randomUUID(),
    startedAt: Date.now(),
    questions: fullSession(questions),
  }));
  const [index, setIndex] = useState(0);
  const [saved, setSaved] = useState<MockAttempt[]>([]);
  const now = useNow(1000);
  const left = FULL_SESSION_MINUTES * 60 - (now.getTime() - session.startedAt) / 1000;
  const current = session.questions[index];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold">
          {current ? `Pregunta ${index + 1} de ${session.questions.length}` : 'Simulacro terminado'}
        </p>
        <p className={`font-bold tabular ${left < 0 ? 'text-proyecto' : ''}`} aria-label="Tiempo del simulacro">
          {formatSeconds(left >= 0 ? left : Math.floor(left))}
        </p>
      </div>

      {current ? (
        <AnswerFlow
          key={current.id}
          question={current}
          sessionId={session.id}
          onSaved={(attempt) => {
            saveAttempt(attempt);
            setSaved((s) => [...s, attempt]);
            setIndex((i) => i + 1);
          }}
        />
      ) : (
        <div className={card} role="status">
          <p className="text-xl font-bold">Terminaste las {saved.length} preguntas.</p>
          {saved.length > 0 && (
            <p className="mt-1 text-muted">
              Promedio: {(saved.reduce((s, a) => s + rubricAverage(a.rubric), 0) / saved.length).toFixed(1)} de 5. Escucha
              tus respuestas en el Historial.
            </p>
          )}
        </div>
      )}

      <button type="button" className={btn.link} onClick={onExit}>
        {current ? 'Salir del simulacro' : 'Volver'}
      </button>
    </div>
  );
}

// --- Question bank ----------------------------------------------------------

function QuestionBank() {
  const { questions, addQuestion, restoreDefaults } = useMockStore();
  const [filter, setFilter] = useState<QuestionCategory>('tecnica');
  const [text, setText] = useState('');
  const visible = questions.filter((q) => q.category === filter);

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Categoría">
        {CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={filter === c}
            className={`${btn.small} ${filter === c ? 'border-accent bg-accent text-accent-ink' : ''}`}
            onClick={() => setFilter(c)}
          >
            {CATEGORY_LABEL[c]} ({questions.filter((q) => q.category === c).length})
          </button>
        ))}
      </div>

      <form
        className={`${card} mt-4`}
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          addQuestion(filter, text);
          setText('');
        }}
      >
        <label htmlFor="new-question" className="font-bold">
          Nueva pregunta ({CATEGORY_LABEL[filter]})
        </label>
        <textarea
          id="new-question"
          rows={2}
          className={`${input} mt-1 w-full py-2`}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className={`${btn.secondary} mt-2`} disabled={!text.trim()}>
          Añadir
        </button>
      </form>

      <ul className="mt-4 space-y-2">
        {visible.map((q) => (
          <QuestionRow key={q.id} question={q} />
        ))}
      </ul>

      <button type="button" className={`${btn.link} mt-4`} onClick={restoreDefaults}>
        Restaurar las preguntas originales
      </button>
    </div>
  );
}

function QuestionRow({ question }: { question: Question }) {
  const { updateQuestion, removeQuestion } = useMockStore();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(question.text);
  const [confirming, setConfirming] = useState(false);

  if (editing) {
    return (
      <li className={card}>
        <label htmlFor={`edit-${question.id}`} className="sr-only">
          Editar pregunta
        </label>
        <textarea
          id={`edit-${question.id}`}
          rows={3}
          className={`${input} w-full py-2`}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            className={btn.small}
            disabled={!text.trim()}
            onClick={() => {
              updateQuestion(question.id, { category: question.category, text });
              setEditing(false);
            }}
          >
            Guardar
          </button>
          <button type="button" className={btn.small} onClick={() => setEditing(false)}>
            Cancelar
          </button>
        </div>
      </li>
    );
  }

  return (
    <li className={card}>
      <p lang={question.category === 'ingles' ? 'en' : 'es'}>{question.text}</p>
      <div className="mt-2 flex gap-2">
        <button type="button" className={btn.small} onClick={() => setEditing(true)}>
          Editar
        </button>
        {confirming ? (
          <>
            <button type="button" className={`${btn.small} text-proyecto`} onClick={() => removeQuestion(question.id)}>
              Sí, borrar
            </button>
            <button type="button" className={btn.small} onClick={() => setConfirming(false)}>
              No
            </button>
          </>
        ) : (
          <button type="button" className={btn.small} onClick={() => setConfirming(true)}>
            Borrar
          </button>
        )}
      </div>
    </li>
  );
}

// --- History ----------------------------------------------------------------

function History() {
  const { attempts, removeAttempt } = useMockStore();
  const progress = mockProgress(attempts);
  const newestFirst = [...attempts].reverse();

  if (attempts.length === 0) return <p className="text-muted">Todavía no hay respuestas guardadas.</p>;

  return (
    <div>
      <div className={card}>
        <p className="font-bold">Tu progreso ({progress.count} respuestas)</p>
        <table className="mt-2 w-full text-sm">
          <thead>
            <tr className="text-left text-muted">
              <th scope="col" className="py-1">Criterio</th>
              <th scope="col" className="py-1 text-right">Primeras 5</th>
              <th scope="col" className="py-1 text-right">Últimas 5</th>
            </tr>
          </thead>
          <tbody>
            {CRITERIA.map((c) => (
              <tr key={c.id} className="border-t border-line">
                <th scope="row" className="py-1.5 text-left font-normal">{c.label}</th>
                <td className="py-1.5 text-right tabular">{progress.first?.[c.id].toFixed(1)}</td>
                <td className="py-1.5 text-right font-bold tabular">{progress.recent?.[c.id].toFixed(1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="mt-4 space-y-3">
        {newestFirst.map((a) => (
          <li key={a.id} className={card}>
            <p className="text-sm text-muted">
              {CATEGORY_LABEL[a.category]} · {new Date(a.at).toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' })}
              {a.sessionId && ' · simulacro completo'}
            </p>
            <p className="mt-1 font-bold" lang={a.category === 'ingles' ? 'en' : 'es'}>
              {a.questionText}
            </p>
            <p className="mt-1 text-sm">
              {formatSeconds(a.durationSec)} · promedio <strong>{rubricAverage(a.rubric).toFixed(1)}</strong> ·{' '}
              {CRITERIA.map((c) => `${c.label} ${a.rubric[c.id]}`).join(', ')}
            </p>
            {a.audioId && (
              <div className="mt-2">
                <StoredAudio audioId={a.audioId} label={`Respuesta a: ${a.questionText}`} />
              </div>
            )}
            <button type="button" className={`${btn.small} mt-2`} onClick={() => removeAttempt(a.id)}>
              Borrar
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
