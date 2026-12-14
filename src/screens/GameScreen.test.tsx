import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { transform } from 'sucrase';
import { MemoryRouter } from 'react-router';
import { AppRoutes } from '../App';
import { contentOf } from '../game/content';
import { workerScript } from '../game/runner';
import type { CodeChallenge, Exercise } from '../game/types';
import { useCardsStore } from '../store/cardsStore';
import { totalXp, useGameStore } from '../store/gameStore';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

/** Answers an exercise correctly, the way a person would. */
async function answerRight(ex: Exercise) {
  const user = userEvent.setup();
  const click = (name: string) => user.click(screen.getAllByRole('button', { name }).find((b) => !b.hasAttribute('disabled'))!);
  switch (ex.t) {
    case 'mc':
      return click(ex.opts[ex.a]);
    case 'tf':
      return click(ex.a ? 'Verdadero' : 'Falso');
    case 'chips':
      return click(ex.a);
    case 'bug':
      return user.click(screen.getByRole('button', { name: new RegExp(`^${ex.a + 1}`) }));
    case 'match':
      for (const [l, r] of ex.pairs) {
        await click(l);
        await click(r);
      }
      return;
    case 'order':
      for (const item of ex.items) await click(item);
      return;
    case 'en':
      for (const w of ex.words) await click(w);
      return;
  }
}

describe('Jugar', () => {
  it('shows the 14 units and a button to continue', () => {
    renderAt('/jugar');
    expect(screen.getByRole('heading', { name: 'Jugar' })).toBeInTheDocument();
    expect(screen.getByText('TypeScript base')).toBeInTheDocument();
    expect(screen.getByText('La entrevista')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Continuar: Episodio 1/ })).toBeInTheDocument();
  });

  it('switches the subtitles language', async () => {
    renderAt('/jugar');
    await userEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(useGameStore.getState().capLang).toBe('en');
  });

  it('a whole level answered right gives XP and marks the step done', async () => {
    const level = contentOf('ts-base')!.lessons.levels[0];
    renderAt('/jugar/ts-base/nivel/tipos');
    for (const ex of level.exercises) {
      expect(screen.getByRole('heading', { level: 1, name: ex.q })).toBeInTheDocument();
      await answerRight(ex);
      await userEvent.click(screen.getByRole('button', { name: 'Comprobar' }));
      expect(screen.getByRole('heading', { level: 2, name: /Bien|Combo/ })).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: 'Continuar' }));
    }
    expect(screen.getByRole('heading', { name: 'Nivel completado' })).toBeInTheDocument();
    expect(screen.getByText('100%')).toBeInTheDocument();
    const { done, xpByDay } = useGameStore.getState();
    expect(done['ts-base/level/tipos']).toBeGreaterThan(0);
    expect(totalXp(xpByDay)).toBeGreaterThan(20);
  });

  it('a miss shows the right answer, repeats the exercise at the end and makes a review card', async () => {
    renderAt('/jugar/ts-base/nivel/tipos');
    await userEvent.click(screen.getByRole('button', { name: 'string' }));
    await userEvent.click(screen.getByRole('button', { name: 'Comprobar' }));
    expect(screen.getByRole('heading', { name: 'Casi' })).toBeInTheDocument();
    expect(screen.getByText('number', { selector: '.font-mono' })).toBeInTheDocument();
    expect(useCardsStore.getState().cards).toHaveLength(1);
    expect(useCardsStore.getState().cards[0].front).toContain('¿Qué tipo infiere TypeScript aquí?');
  });

  it('a parsons challenge is won by tapping the lines in order', async () => {
    const ch = contentOf('http-sql')!.lessons.challenge;
    if (ch.kind !== 'parsons') throw new Error('expected parsons');
    renderAt('/jugar/http-sql/reto');
    const pool = screen.getByText(ch.lines[0], { selector: 'button' }).parentElement!;
    for (const line of ch.lines) await userEvent.click(within(pool).getByRole('button', { name: line }));
    await userEvent.click(screen.getByRole('button', { name: 'Comprobar' }));
    expect(screen.getByRole('heading', { name: 'Reto superado' })).toBeInTheDocument();
    expect(useGameStore.getState().done['http-sql/challenge/reto']).toBeGreaterThan(0);
  });

  it('the code runner reports each test, also when the code throws', () => {
    const ch = contentOf('ts-base')!.lessons.challenge as CodeChallenge;
    const run = (src: string) => {
      let got: unknown[] = [];
      const js = transform(src, { transforms: ['typescript'] }).code;
      new Function('self', workerScript(js, ch))({ postMessage: (r: unknown[]) => (got = r) });
      return got;
    };
    expect(run(ch.solution)).toEqual(ch.tests.map(() => true));
    expect(run('function precioTotal(a: number, b: number): number { throw new Error("boom"); }')[0]).toBe('Error: boom');
  });
});
