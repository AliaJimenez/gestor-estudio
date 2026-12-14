import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { btn, card } from '../components/ui';
import { jornadaOnDate } from '../domain/jornada';
import { dueCards } from '../domain/sm2';
import { CONTENT, EPISODES, unitNumber } from '../game/content';
import { DAILY_GOAL_XP, STORY_XP } from '../game/grade';
import { nextStep, playerLevel, streak, unitPercent, unitSteps, type Step, type UnitContent } from '../game/progress';
import { useStoryPlayer } from '../game/useStory';
import { useToday } from '../hooks/useToday';
import { useCalendarStore } from '../store/calendarStore';
import { useCardsStore } from '../store/cardsStore';
import { totalXp, useGameStore } from '../store/gameStore';

const KIND_LABEL: Record<Step['kind'], string> = { episode: 'Serie', story: 'Historia', level: 'Nivel', challenge: 'Reto' };
const KIND_STYLE: Record<Step['kind'], string> = {
  episode: 'bg-proyecto-soft text-proyecto',
  story: 'bg-repaso-soft text-repaso',
  level: 'bg-teoria-soft text-teoria',
  challenge: 'bg-practica-soft text-practica',
};

/** The game: units as paths of episode, stories, levels and a code challenge. */
export function GameScreen() {
  const today = useToday();
  const placements = useCalendarStore((s) => s.placements);
  const { done, xpByDay, capLang, setCapLang, finish } = useGameStore();
  const play = useStoryPlayer();
  const navigate = useNavigate();

  // Today's unit follows the study plan; on a rest day, the first unfinished one.
  const todayDayId = jornadaOnDate(placements, today)?.day.id;
  const paths = useMemo(() => CONTENT.map((c) => ({ c, steps: unitSteps(c) })), []);
  const current =
    paths.find((p) => p.c.unit.dayId === todayDayId) ?? paths.find((p) => nextStep(p.steps, done)) ?? paths[0];
  const [open, setOpen] = useState<string>(current.c.unit.id);

  const xp = totalXp(xpByDay);
  const todayXp = xpByDay[today] ?? 0;
  const lvl = playerLevel(xp);
  const days = streak(xpByDay, today);

  const start = (c: UnitContent, step: Step) => {
    if (step.kind === 'level') return navigate(`/${c.unit.id}/nivel/${step.ref}`);
    if (step.kind === 'challenge') return navigate(`/${c.unit.id}/reto`);
    const story = step.kind === 'episode' ? EPISODES.find((e) => e.id === step.ref) : c.stories.find((s) => s.id === step.ref);
    if (!story) return;
    const steps = unitSteps(c);
    const after = steps[steps.findIndex((s) => s.key === step.key) + 1];
    play(c.unit, story, after ? `Seguir: ${KIND_LABEL[after.kind].toLowerCase()}` : 'Terminar', () => {
      finish(step.key, STORY_XP);
      if (after && (after.kind === 'level' || after.kind === 'challenge')) start(c, after);
    });
  };

  const next = nextStep(current.steps, done);

  return (
    <div className="grid gap-4 pb-6">
      <header className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-sm font-bold text-muted">Aprender jugando</p>
          <h1 className="font-display text-3xl font-bold">Jugar</h1>
        </div>
        <div className="flex items-center gap-1 rounded-xl border border-line bg-surface p-1 text-sm font-bold" role="group" aria-label="Subtítulos de las historias">
          <span className="px-2 text-muted">Subtítulos</span>
          {(['es', 'en'] as const).map((l) => (
            <button key={l} type="button" aria-pressed={capLang === l} onClick={() => setCapLang(l)}
              className={`min-h-10 rounded-lg px-3 ${capLang === l ? 'bg-accent text-accent-ink' : ''}`}>
              {l === 'es' ? 'Español' : 'English'}
            </button>
          ))}
        </div>
      </header>

      <section className={`${card} grid grid-cols-3 gap-3 text-center`} aria-label="Tu progreso">
        <div>
          <p className="font-display text-2xl font-bold text-accent">{todayXp}/{DAILY_GOAL_XP}</p>
          <p className="text-sm text-muted">XP de hoy</p>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Meta diaria" aria-valuenow={Math.min(100, Math.round((todayXp / DAILY_GOAL_XP) * 100))} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (todayXp / DAILY_GOAL_XP) * 100)}%` }} />
          </div>
        </div>
        <div>
          <p className="font-display text-2xl font-bold">{days}</p>
          <p className="text-sm text-muted">{days === 1 ? 'día seguido' : 'días seguidos'}</p>
        </div>
        <div>
          <p className="font-display text-2xl font-bold">Nivel {lvl.level}</p>
          <p className="text-sm text-muted">{lvl.size - lvl.into} XP para subir</p>
        </div>
      </section>

      <DueCardsLink today={today} />

      {next && (
        <button type="button" className={`${btn.primary} w-full`} onClick={() => start(current.c, next)}>
          Continuar: {next.title}
        </button>
      )}

      <ol className="grid gap-3">
        {paths.map(({ c, steps }) => {
          const pct = unitPercent(steps, done);
          const isOpen = open === c.unit.id;
          const isToday = c.unit.dayId === todayDayId;
          const nxt = nextStep(steps, done);
          return (
            <li key={c.unit.id} className={`${card} p-0`}>
              <button type="button" className="flex w-full items-center gap-3 p-4 text-left" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? '' : c.unit.id)}>
                <span className="grid size-12 flex-none place-items-center rounded-xl bg-surface-2 font-display text-sm font-bold">{c.unit.badge}</span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm text-muted">
                    Unidad {unitNumber(c.unit.id)}{isToday ? ' · hoy' : ''}
                  </span>
                  <span className="block font-display text-lg font-bold leading-tight">{c.unit.title}</span>
                  <span className="mt-1 block h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                  </span>
                </span>
                <span className="text-sm font-bold text-muted">{pct}%</span>
              </button>
              {isOpen && (
                <ol className="grid gap-2 border-t border-line p-4" aria-label={`Camino de ${c.unit.title}`}>
                  {steps.map((s, i) => {
                    const isDone = Boolean(done[s.key]);
                    const isNext = nxt?.key === s.key;
                    return (
                      <li key={s.key} style={{ marginLeft: `${[0, 1.5, 3, 1.5][i % 4]}rem` }}>
                        <button type="button" onClick={() => start(c, s)}
                          className={`flex min-h-14 w-full items-center gap-3 rounded-2xl border p-2 pr-3 text-left ${isNext ? 'border-accent ring-2 ring-accent' : 'border-line'}`}>
                          <span className={`grid size-10 flex-none place-items-center rounded-full text-xs font-bold ${isDone ? 'bg-accent text-accent-ink' : KIND_STYLE[s.kind]}`}>
                            {i + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-xs font-bold uppercase text-muted">{KIND_LABEL[s.kind]}{isDone ? ' · hecho' : isNext ? ' · sigue' : ''}</span>
                            <span className="block font-bold leading-tight">{s.title}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/** Review cards due today (most come from mistakes in the levels). */
function DueCardsLink({ today }: { today: string }) {
  const due = useCardsStore((s) => dueCards(s.cards, today).length);
  if (!due) return null;
  return (
    <Link to="/tarjetas" className={`${card} flex min-h-14 items-center justify-between gap-2 font-bold`}>
      <span>Tarjetas pendientes hoy: <span className="tabular">{due}</span></span>
      <span className="text-accent">Repasar</span>
    </Link>
  );
}
