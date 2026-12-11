import { useEffect, useRef, useState } from 'react';
import { CATEGORY_LABEL, type Question } from '../data/questionBank';
import { ANSWER_SECONDS, CRITERIA, formatSeconds, type MockAttempt, type Rubric } from '../domain/mock';
import { useNow } from '../hooks/useNow';
import { useRecorder } from '../hooks/useRecorder';
import { playChime, unlockAudio, vibrate } from '../lib/alerts';
import { saveBlob } from '../storage/idb';
import { useSettingsStore } from '../store/settingsStore';
import { btn, card } from './ui';

interface AnswerFlowProps {
  question: Question;
  sessionId?: string;
  onSaved: (attempt: MockAttempt) => void;
}

type Step = 'ready' | 'answering' | 'review';

/**
 * One question: read it, answer out loud for ~90 s while it records, listen back,
 * score yourself with the rubric and save.
 */
export function AnswerFlow({ question, sessionId, onSaved }: AnswerFlowProps) {
  const recorder = useRecorder();
  const [requestedStep, setStep] = useState<Step>('ready');
  // Once the recorder delivers the file, the answer moves to review on its own.
  const step: Step = requestedStep === 'answering' && recorder.state === 'stopped' ? 'review' : requestedStep;
  // Fallback timer when the microphone is not available.
  const [manualStart, setManualStart] = useState<number | null>(null);
  const [manualDurationMs, setManualDurationMs] = useState(0);
  const [rubric, setRubric] = useState<Partial<Rubric>>({});
  const [saving, setSaving] = useState(false);
  const chimed = useRef(false);
  const now = useNow(250);
  const settings = useSettingsStore();

  // Answer time: from the manual timer while it runs, its final value after, otherwise the recorder's.
  const elapsedMs =
    manualStart !== null ? now.getTime() - manualStart : manualDurationMs > 0 ? manualDurationMs : recorder.elapsedMs;
  const left = ANSWER_SECONDS - elapsedMs / 1000;

  // Chime once when the 90 seconds are up (the recording keeps going).
  useEffect(() => {
    if (step === 'answering' && left <= 0 && !chimed.current) {
      chimed.current = true;
      if (settings.soundOn) playChime();
      if (settings.vibrationOn) vibrate();
    }
  }, [left, step, settings.soundOn, settings.vibrationOn]);

  const begin = async () => {
    unlockAudio();
    chimed.current = false;
    setStep('answering');
    await recorder.start();
  };

  const beginWithoutMic = () => {
    chimed.current = false;
    recorder.reset();
    setManualStart(Date.now());
    setStep('answering');
  };

  const finish = () => {
    if (manualStart !== null) {
      setManualDurationMs(Date.now() - manualStart);
      setManualStart(null);
      setStep('review');
    } else {
      recorder.stop();
    }
  };

  const redo = () => {
    recorder.reset();
    setManualStart(null);
    setManualDurationMs(0);
    setRubric({});
    setStep('ready');
  };

  const complete = CRITERIA.every((c) => rubric[c.id] !== undefined);

  const save = async () => {
    if (!complete) return;
    setSaving(true);
    const id = crypto.randomUUID();
    let audioId: string | undefined;
    if (recorder.blob) {
      try {
        await saveBlob('audio', id, recorder.blob);
        audioId = id;
      } catch {
        audioId = undefined; // saving audio failed (e.g. storage full): keep the scores anyway
      }
    }
    onSaved({
      id,
      questionId: question.id,
      questionText: question.text,
      category: question.category,
      at: new Date().toISOString(),
      durationSec: Math.round(elapsedMs / 1000),
      audioId,
      rubric: rubric as Rubric,
      sessionId,
    });
    setSaving(false);
  };

  return (
    <div className={card}>
      <p className="text-sm font-bold uppercase tracking-wide text-muted">{CATEGORY_LABEL[question.category]}</p>
      <p className="mt-1 text-xl font-bold leading-snug" lang={question.category === 'ingles' ? 'en' : 'es'}>
        {question.text}
      </p>

      {step === 'ready' && (
        <>
          <p className="mt-3 text-sm text-muted">
            Piensa 10 segundos. Luego responde en voz alta; tienes {ANSWER_SECONDS} segundos y se graba tu voz.
          </p>
          <button type="button" className={`${btn.primary} mt-4 w-full`} onClick={begin}>
            Empezar a responder
          </button>
        </>
      )}

      {step === 'answering' && (
        <div className="mt-4 text-center">
          {recorder.state === 'error' && manualStart === null ? (
            <div role="alert">
              <p className="font-bold text-proyecto">{recorder.error}</p>
              <button type="button" className={`${btn.secondary} mt-3`} onClick={beginWithoutMic}>
                Responder sin grabar
              </button>
            </div>
          ) : (
            <>
              <p className="text-sm font-bold uppercase tracking-wide text-muted">
                {recorder.state === 'paused' ? 'En pausa' : manualStart !== null ? 'Sin grabación' : 'Grabando'}
              </p>
              <p
                className={`text-6xl font-bold tabular ${left < 0 ? 'text-proyecto' : ''}`}
                role="timer"
                aria-label={left >= 0 ? `Quedan ${formatSeconds(left)}` : `Tiempo excedido ${formatSeconds(left)}`}
              >
                {formatSeconds(left >= 0 ? Math.ceil(left) : Math.floor(left))}
              </p>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {manualStart === null &&
                  (recorder.state === 'paused' ? (
                    <button type="button" className={btn.secondary} onClick={recorder.resume}>
                      Reanudar
                    </button>
                  ) : (
                    <button type="button" className={btn.secondary} onClick={recorder.pause}>
                      Pausar
                    </button>
                  ))}
                <button type="button" className={`${btn.primary} ${manualStart !== null ? 'col-span-2' : ''}`} onClick={finish}>
                  Terminar
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {step === 'review' && (
        <div className="mt-4">
          <p className="text-sm text-muted">Duración: {formatSeconds(Math.round(elapsedMs / 1000))}</p>
          {recorder.url ? (
            <audio controls src={recorder.url} className="mt-2 w-full" aria-label="Escuchar mi respuesta" />
          ) : (
            <p className="mt-2 text-sm text-muted">Sin audio.</p>
          )}
          <RubricInput value={rubric} onChange={setRubric} />
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" className={btn.secondary} onClick={redo}>
              Regrabar
            </button>
            <button type="button" className={btn.primary} disabled={!complete || saving} onClick={save}>
              Guardar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function RubricInput({ value, onChange }: { value: Partial<Rubric>; onChange: (r: Partial<Rubric>) => void }) {
  return (
    <div className="mt-4 space-y-4">
      <p className="font-bold">Autoevaluación (1 a 5)</p>
      {CRITERIA.map((c) => (
        <fieldset key={c.id}>
          <legend className="font-bold">
            {c.label} <span className="font-normal text-sm text-muted">· {c.hint}</span>
          </legend>
          <div className="mt-1 flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className="flex-1">
                <input
                  type="radio"
                  name={`rubric-${c.id}`}
                  value={n}
                  className="peer sr-only"
                  checked={value[c.id] === n}
                  onChange={() => onChange({ ...value, [c.id]: n })}
                />
                <span
                  className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface font-bold
                             peer-checked:border-accent peer-checked:bg-accent peer-checked:text-accent-ink peer-focus-visible:outline-3 peer-focus-visible:outline-accent"
                >
                  {n}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
