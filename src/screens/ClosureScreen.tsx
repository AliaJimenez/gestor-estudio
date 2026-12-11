import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ClosureRecorder } from '../components/ClosureRecorder';
import { DrawingCanvas } from '../components/DrawingCanvas';
import { Icon } from '../components/Icon';
import { btn, card, input } from '../components/ui';
import {
  buildClosure,
  canStartClosure,
  checkClosure,
  closureTopics,
  guideQuestions,
  MIN_AUDIO_SECONDS,
  MIN_TEXT_CHARS,
  reinforcementBlock,
  suggestedCards,
  weakTopics,
  type ClosureDraft,
  type SuggestedCard,
} from '../domain/closure';
import { jornadaOf } from '../domain/jornada';
import { realBlockMinutes } from '../domain/stats';
import { useCalendarStore } from '../store/calendarStore';
import { useCardsStore } from '../store/cardsStore';
import { useClosureStore } from '../store/closureStore';
import { useDayLogStore } from '../store/dayLogStore';

type Mode = 'texto' | 'voz' | 'mano';

export function ClosureScreen() {
  const { dayId = '' } = useParams();
  const placements = useCalendarStore((s) => s.placements);
  const addReinforcement = useCalendarStore((s) => s.addReinforcement);
  const log = useDayLogStore((s) => s.logs[dayId]);
  const closeDay = useDayLogStore((s) => s.closeDay);
  const { drafts, closures, ensureDraft, updateDraft, saveClosure } = useClosureStore();
  const [suggestions, setSuggestions] = useState<SuggestedCard[] | null>(null);
  const [reinforced, setReinforced] = useState(false);

  const jornada = useMemo(() => jornadaOf(placements, dayId), [placements, dayId]);
  const blocks = useMemo(() => jornada?.blocks.map((b) => b.block) ?? [], [jornada]);
  const ready = jornada ? canStartClosure(blocks, log) : false;

  // Create the draft once the closure becomes available (ensureDraft does nothing if it exists).
  useEffect(() => {
    if (ready) ensureDraft(dayId, blocks);
  }, [dayId, ready, blocks, ensureDraft]);

  if (!jornada) {
    return <p className="text-muted">No encontré esa jornada.</p>;
  }

  const back = (
    <Link to="/" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent">
      <Icon name="back" className="h-5 w-5" />
      Hoy
    </Link>
  );

  // Just closed: show what comes next (suggested cards, reinforcement).
  if (suggestions) {
    return (
      <section className="mx-auto max-w-2xl">
        {back}
        <h1 className="mt-1 text-2xl font-bold">{jornada.day.label} completado</h1>
        <p className="mt-2 text-muted">Tu cierre quedó guardado en el Diario de aprendizaje.</p>
        {reinforced && (
          <p className="mt-3 rounded-xl bg-repaso-soft p-3">
            Añadí un bloque de refuerzo de 10 minutos al inicio de tu próxima jornada con los temas que calificaste con 1 o 2.
          </p>
        )}
        {suggestions.length > 0 && <SuggestedCards initial={suggestions} />}
        <div className="mt-6 flex flex-wrap gap-2">
          <Link to="/diario" className={btn.secondary}>
            Ver el diario
          </Link>
          <Link to="/" className={btn.secondary}>
            Volver a Hoy
          </Link>
        </div>
      </section>
    );
  }

  if (closures[dayId]) {
    return (
      <section className="mx-auto max-w-2xl">
        {back}
        <h1 className="mt-1 text-2xl font-bold">{jornada.day.label} ya está cerrado</h1>
        <Link to="/diario" className={`${btn.link} mt-2`}>
          Verlo en el diario
        </Link>
      </section>
    );
  }

  if (!ready) {
    return (
      <section className="mx-auto max-w-2xl">
        {back}
        <h1 className="mt-1 text-2xl font-bold">Cierre del día</h1>
        <p className="mt-2 text-muted">El cierre se activa cuando terminas todos los bloques de la jornada.</p>
      </section>
    );
  }

  const draft = drafts[dayId];
  if (!draft) return null;

  const topics = closureTopics(blocks);
  const check = checkClosure(draft, topics);
  const update = (changes: Partial<ClosureDraft>) => updateDraft(dayId, changes);
  const suggestedHours = Math.round((realBlockMinutes(jornada, log) / 60) * 4) / 4;

  const close = () => {
    const closedAt = new Date().toISOString();
    const closure = buildClosure(dayId, draft, topics, closedAt);
    if (!closure) return;
    saveClosure(closure);
    closeDay(dayId, closedAt);
    const weak = weakTopics(closure);
    const block = reinforcementBlock(dayId, weak);
    if (block) addReinforcement(dayId, block);
    setReinforced(!!block);
    setSuggestions(suggestedCards(dayId, weak, blocks));
  };

  return (
    <section className="mx-auto max-w-2xl">
      {back}
      <h1 className="mt-1 text-2xl font-bold">Cierre del día · {jornada.day.label}</h1>
      <p className="mt-2">
        Explica lo que aprendiste <strong>sin mirar tus notas</strong>. Basta con una forma: escribir, hablar o escribir a mano.
        La app no corrige tu respuesta; solo pide el mínimo.
      </p>

      <GuideQuestions draft={draft} onChange={(questions) => update({ questions })} reset={() => update({ questions: guideQuestions(blocks) })} />

      <AnswerModes dayId={dayId} draft={draft} check={check} update={update} />

      <section className="mt-6">
        <h2 className="text-lg font-bold">Autoevaluación</h2>
        <p className="text-sm text-muted">¿Pude explicarlo sin mirar mis notas? 1 = nada, 5 = perfecto.</p>
        <div className="mt-3 space-y-4">
          {topics.map((t) => (
            <Scale
              key={t.blockId}
              legend={t.title}
              name={`rating-${t.blockId}`}
              value={draft.ratings[t.blockId]}
              onChange={(n) => update({ ratings: { ...draft.ratings, [t.blockId]: n } })}
            />
          ))}
        </div>
      </section>

      <section className="mt-6 space-y-4">
        <h2 className="text-lg font-bold">Bitácora del día</h2>
        <Scale legend="Energía del día" name="energy" value={draft.energy} onChange={(n) => update({ energy: n })} />
        <div>
          <label htmlFor="focus-hours" className="font-bold">
            Horas reales de enfoque
          </label>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <input
              id="focus-hours"
              type="number"
              min={0}
              max={16}
              step={0.25}
              className={`${input} w-28`}
              value={draft.focusHours ?? ''}
              onChange={(e) => update({ focusHours: e.target.value === '' ? undefined : Number(e.target.value) })}
            />
            {suggestedHours > 0 && (
              <button type="button" className={btn.small} onClick={() => update({ focusHours: suggestedHours })}>
                Usar {suggestedHours} h (tiempo en bloques)
              </button>
            )}
          </div>
        </div>
        <div>
          <label htmlFor="english-line" className="font-bold">
            Frase final en inglés
          </label>
          <input
            id="english-line"
            lang="en"
            className={`${input} mt-1 w-full`}
            placeholder="Today I learned…"
            value={draft.englishLine}
            onChange={(e) => update({ englishLine: e.target.value })}
          />
        </div>
      </section>

      <div className="mt-8">
        {check.missing.length > 0 && (
          <ul className="mb-3 list-disc space-y-1 pl-5 text-sm text-muted" aria-label="Falta para cerrar">
            {check.missing.map((m) => (
              <li key={m}>{m}</li>
            ))}
          </ul>
        )}
        <button type="button" className={`${btn.primary} w-full`} disabled={!check.canClose} onClick={close}>
          Cerrar el día
        </button>
      </div>
    </section>
  );
}

function GuideQuestions({ draft, onChange, reset }: { draft: ClosureDraft; onChange: (q: string[]) => void; reset: () => void }) {
  const [editing, setEditing] = useState(false);
  return (
    <section className={`${card} mt-4`}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">Preguntas guía</h2>
        <button type="button" className={btn.small} onClick={() => setEditing((v) => !v)}>
          {editing ? 'Listo' : 'Editar'}
        </button>
      </div>
      {editing ? (
        <div className="mt-2 space-y-2">
          {draft.questions.map((q, i) => (
            <div key={i}>
              <label htmlFor={`guide-${i}`} className="sr-only">
                Pregunta {i + 1}
              </label>
              <textarea
                id={`guide-${i}`}
                rows={2}
                className={`${input} w-full py-2`}
                value={q}
                onChange={(e) => onChange(draft.questions.map((x, j) => (j === i ? e.target.value : x)))}
              />
            </div>
          ))}
          <button type="button" className={btn.link} onClick={reset}>
            Volver a las preguntas generadas
          </button>
        </div>
      ) : (
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          {draft.questions.map((q, i) => (
            <li key={i}>{q}</li>
          ))}
        </ol>
      )}
    </section>
  );
}

function AnswerModes({
  dayId,
  draft,
  check,
  update,
}: {
  dayId: string;
  draft: ClosureDraft;
  check: ReturnType<typeof checkClosure>;
  update: (c: Partial<ClosureDraft>) => void;
}) {
  const [mode, setMode] = useState<Mode>('texto');
  const tabs: { id: Mode; label: string; done: boolean; progress: string }[] = [
    { id: 'texto', label: 'Escribir', done: check.textOk, progress: `${check.textChars}/${MIN_TEXT_CHARS}` },
    { id: 'voz', label: 'Hablar', done: check.audioOk, progress: `${Math.round(check.audioSeconds)}/${MIN_AUDIO_SECONDS} s` },
    { id: 'mano', label: 'A mano', done: check.drawingOk, progress: `${check.drawnPages} pág.` },
  ];

  return (
    <section className="mt-6">
      <h2 className="text-lg font-bold">Tu respuesta</h2>
      <p className="text-sm text-muted" role="status">
        {check.answerOk ? 'Mínimo cumplido. Puedes seguir añadiendo si quieres.' : 'Completa al menos una de las tres formas.'}
      </p>
      <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-surface-2 p-1" role="tablist" aria-label="Forma de responder">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={mode === t.id}
            className={`min-h-14 rounded-lg px-2 text-sm font-bold ${mode === t.id ? 'bg-surface shadow-sm' : 'text-muted'}`}
            onClick={() => setMode(t.id)}
          >
            <span className="block">
              {t.label}
              {t.done && <span className="text-practica"> · listo</span>}
            </span>
            <span className="block text-xs font-normal tabular">{t.progress}</span>
          </button>
        ))}
      </div>

      <div className={`${card} mt-3`} role="tabpanel">
        {mode === 'texto' && (
          <div>
            <label htmlFor="closure-text" className="sr-only">
              Escribe tu explicación
            </label>
            <textarea
              id="closure-text"
              rows={10}
              className="w-full rounded-xl border border-line bg-surface p-3"
              placeholder="Responde las preguntas guía con tus palabras…"
              value={draft.text}
              onChange={(e) => update({ text: e.target.value })}
            />
            <p className={`mt-1 text-sm tabular ${check.textOk ? 'text-practica' : 'text-muted'}`}>
              {check.textChars} de {MIN_TEXT_CHARS} caracteres
            </p>
          </div>
        )}
        {mode === 'voz' && (
          <ClosureRecorder
            dayId={dayId}
            recordings={draft.recordings}
            transcript={draft.transcript}
            onRecordingsChange={(recordings) => update({ recordings })}
            onTranscriptChange={(transcript) => update({ transcript })}
          />
        )}
        {mode === 'mano' && <DrawingCanvas dayId={dayId} pages={draft.pages} onPagesChange={(pages) => update({ pages })} />}
      </div>
    </section>
  );
}

function Scale({
  legend,
  name,
  value,
  onChange,
}: {
  legend: string;
  name: string;
  value: number | undefined;
  onChange: (n: number) => void;
}) {
  return (
    <fieldset>
      <legend className="font-bold">{legend}</legend>
      <div className="mt-1 flex gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className="flex-1">
            <input
              type="radio"
              name={name}
              value={n}
              className="peer sr-only"
              checked={value === n}
              onChange={() => onChange(n)}
            />
            <span className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface font-bold peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink peer-focus-visible:outline-3 peer-focus-visible:outline-accent">
              {n}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Cards suggested from weak topics: edit, approve or discard each one. */
function SuggestedCards({ initial }: { initial: SuggestedCard[] }) {
  const add = useCardsStore((s) => s.add);
  const [items, setItems] = useState(initial.map((c) => ({ ...c, status: 'pendiente' as 'pendiente' | 'aprobada' | 'descartada' })));

  const set = (i: number, changes: Partial<(typeof items)[number]>) =>
    setItems((list) => list.map((x, j) => (j === i ? { ...x, ...changes } : x)));

  return (
    <section className="mt-6">
      <h2 className="text-lg font-bold">Tarjetas sugeridas</h2>
      <p className="text-sm text-muted">Para los temas que calificaste con 1 o 2. Edítalas si quieres y apruébalas.</p>
      <ul className="mt-3 space-y-3">
        {items.map((c, i) => (
          <li key={c.blockId} className={card}>
            {c.status === 'pendiente' ? (
              <>
                <label className="block text-sm font-bold" htmlFor={`sug-front-${i}`}>
                  Frente
                </label>
                <textarea
                  id={`sug-front-${i}`}
                  rows={2}
                  className={`${input} mt-1 w-full py-2`}
                  value={c.front}
                  onChange={(e) => set(i, { front: e.target.value })}
                />
                <label className="mt-2 block text-sm font-bold" htmlFor={`sug-back-${i}`}>
                  Reverso
                </label>
                <textarea
                  id={`sug-back-${i}`}
                  rows={3}
                  className={`${input} mt-1 w-full py-2`}
                  value={c.back}
                  onChange={(e) => set(i, { back: e.target.value })}
                />
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className={btn.small}
                    disabled={!c.front.trim() || !c.back.trim()}
                    onClick={() => {
                      add(c.front, c.back, { dayId: c.dayId, blockId: c.blockId });
                      set(i, { status: 'aprobada' });
                    }}
                  >
                    Aprobar
                  </button>
                  <button type="button" className={btn.small} onClick={() => set(i, { status: 'descartada' })}>
                    Descartar
                  </button>
                </div>
              </>
            ) : (
              <p className="text-muted">
                {c.status === 'aprobada' ? 'Añadida a tus tarjetas: ' : 'Descartada: '}
                {c.front}
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
