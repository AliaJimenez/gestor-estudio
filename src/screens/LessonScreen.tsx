import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { btn } from '../components/ui';
import { contentOf, unitNumber } from '../game/content';
import { ExerciseView } from '../game/ExerciseView';
import { feedback } from '../game/feedback';
import { isRight, LEVEL_BONUS_XP, reviewCard, rightAnswerText, xpFor } from '../game/grade';
import { stepKey, unitSteps } from '../game/progress';
import type { Answer } from '../game/types';
import { useCardsStore } from '../store/cardsStore';
import { useGameStore } from '../store/gameStore';

/*
 * A level, Duolingo style: one exercise at a time, instant feedback, combos,
 * and missed exercises come back at the end (and become review cards).
 */
export function LessonScreen() {
  const { unitId = '', levelId = '' } = useParams();
  const c = contentOf(unitId);
  const level = c?.lessons.levels.find((l) => l.id === levelId);
  const navigate = useNavigate();
  const { finish, addXp, noteCombo, done: doneSteps } = useGameStore();
  const addCard = useCardsStore((s) => s.add);
  const cards = useCardsStore((s) => s.cards);

  const [queue, setQueue] = useState<number[]>(() => level?.exercises.map((_, i) => i) ?? []);
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [result, setResult] = useState<'right' | 'wrong' | null>(null);
  const [turn, setTurn] = useState(0);
  const [stats, setStats] = useState({ done: 0, combo: 0, best: 0, xp: 0, missed: [] as number[] });
  const [started] = useState(() => Date.now());
  const [secs, setSecs] = useState(0);

  if (!c || !level) {
    return (
      <div className="grid gap-4">
        <p>No encontré ese nivel.</p>
        <Link to="/jugar" className={btn.link}>Volver a Jugar</Link>
      </div>
    );
  }

  const total = level.exercises.length;
  const key = stepKey(c.unit.id, 'level', level.id);
  const index = queue[0];

  if (index === undefined) {
    const firstTry = total - stats.missed.length;
    const steps = unitSteps(c);
    const after = steps[steps.findIndex((s) => s.key === key) + 1];
    return (
      <section className="grid gap-5 py-6 text-center" aria-live="polite">
        <h1 className="font-display text-3xl font-bold">Nivel completado</h1>
        <p className="text-muted">{level.title} · Unidad {unitNumber(c.unit.id)}</p>
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl bg-teoria-soft p-3 text-teoria"><b className="block font-display text-2xl">+{stats.xp + LEVEL_BONUS_XP}</b>XP</div>
          <div className="rounded-2xl bg-practica-soft p-3 text-practica"><b className="block font-display text-2xl">{Math.round((firstTry / total) * 100)}%</b>a la primera</div>
          <div className="rounded-2xl bg-repaso-soft p-3 text-repaso"><b className="block font-display text-2xl">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</b>minutos</div>
        </div>
        {stats.best >= 3 && <p>Mejor combo: <strong>x{stats.best}</strong></p>}
        {stats.missed.length > 0 && <p className="text-muted">Los {stats.missed.length === 1 ? 'fallo quedó' : `${stats.missed.length} fallos quedaron`} en Tarjetas para repasar.</p>}
        {after && after.kind === 'challenge' && (
          <button type="button" className={btn.primary} onClick={() => navigate(`/jugar/${c.unit.id}/reto`)}>Siguiente: reto de código</button>
        )}
        <button type="button" className={after?.kind === 'challenge' ? btn.secondary : btn.primary} onClick={() => navigate('/jugar')}>Volver al camino</button>
      </section>
    );
  }

  const ex = level.exercises[index];
  const retry = stats.missed.includes(index);
  const pct = Math.round((stats.done / total) * 100);

  const check = () => {
    if (answer === null) return;
    const right = isRight(ex, answer);
    setResult(right ? 'right' : 'wrong');
    if (right) {
      feedback.good();
      const combo = stats.combo + 1;
      noteCombo(combo);
      setStats({ ...stats, done: stats.done + 1, combo, best: Math.max(stats.best, combo), xp: stats.xp + xpFor(combo, retry) });
    } else {
      feedback.miss();
      // The first miss of an exercise becomes a review card (once, even if the level is replayed).
      if (!retry) {
        const card = reviewCard(ex);
        if (!cards.some((x) => x.front === card.front)) addCard(card.front, card.back, { dayId: c.unit.dayId });
      }
      setStats({ ...stats, combo: 0, missed: retry ? stats.missed : [...stats.missed, index] });
    }
  };

  const next = () => {
    const rest = queue.slice(1);
    const nextQueue = result === 'wrong' ? [...rest, index] : rest;
    if (nextQueue.length === 0) {
      feedback.win();
      setSecs(Math.round((Date.now() - started) / 1000));
      // The first time counts all the XP; replays add a little practice XP.
      if (doneSteps[key]) addXp(2);
      else finish(key, stats.xp + LEVEL_BONUS_XP);
    }
    setQueue(nextQueue);
    setAnswer(null);
    setResult(null);
    setTurn(turn + 1);
  };

  return (
    <div className="mx-auto grid min-h-[80dvh] max-w-xl grid-rows-[auto_1fr_auto] gap-4">
      <div className="flex items-center gap-3">
        <Link to="/jugar" className="grid size-11 place-items-center rounded-xl text-lg font-bold" aria-label="Salir del nivel">✕</Link>
        <div className="h-4 flex-1 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Progreso del nivel" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
        </div>
        <span className="w-10 text-right font-display font-bold text-repaso" aria-live="polite">{stats.combo >= 2 ? `x${stats.combo}` : ''}</span>
      </div>

      <section className="grid content-start gap-4">
        {retry && <span className="justify-self-start rounded-full bg-proyecto-soft px-3 py-1 text-sm font-bold text-proyecto">Repaso de un fallo</span>}
        <h1 className="font-display text-2xl font-bold">{ex.q}</h1>
        <ExerciseView key={turn} ex={ex} locked={result !== null} onAnswer={setAnswer} />
      </section>

      <div className={`sticky bottom-20 grid gap-2 rounded-2xl p-4 md:bottom-4 ${result === 'right' ? 'bg-practica-soft text-practica' : result === 'wrong' ? 'bg-proyecto-soft text-proyecto' : ''}`} aria-live="polite">
        {result && (
          <>
            <h2 className="font-display text-xl font-bold">{result === 'right' ? (stats.combo >= 3 ? `Combo x${stats.combo}` : '¡Bien!') : 'Casi'}</h2>
            {result === 'wrong' && rightAnswerText(ex) && <p><strong>Respuesta:</strong> <span className="font-mono">{rightAnswerText(ex)}</span></p>}
            <p className="text-ink">{ex.why}</p>
            {result === 'wrong' && <p className="text-sm text-muted">Volverá al final del nivel y quedó guardada como tarjeta de repaso.</p>}
          </>
        )}
        {result === null ? (
          <button type="button" className={btn.primary} disabled={answer === null || (Array.isArray(answer) && answer.length === 0)} onClick={check}>Comprobar</button>
        ) : (
          // eslint-disable-next-line jsx-a11y/no-autofocus -- moving focus to the only action after grading
          <button type="button" className={btn.primary} onClick={next} autoFocus>Continuar</button>
        )}
      </div>
    </div>
  );
}
