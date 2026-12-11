import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { focusMinutes } from '../domain/dayLog';
import { useDayLogStore } from '../store/dayLogStore';

afterEach(() => vi.useRealTimers());

describe('Pomodoro in the block detail', () => {
  it('runs Teoría (120 min) as 50/10/50/10 and records real focus time', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-11T09:00:00-04:00'));
    render(
      <MemoryRouter initialEntries={['/bloque/d01/d01-b1']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('Ciclos del bloque')).toHaveTextContent(
      'Enfoque 50 · Descanso 10 · Enfoque 50 · Descanso 10 = 120 min',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Usar este Pomodoro' }));
    await userEvent.type(screen.getByLabelText('¿Qué voy a lograr en estos 50 minutos?'), 'Entender los tipos básicos');
    await userEvent.click(screen.getByRole('button', { name: 'Empezar enfoque' }));

    expect(screen.getByRole('timer')).toHaveAccessibleName('Enfoque 1 de 2, quedan 50:00');

    // 51 minutes later (e.g. the phone was locked): the clock, not the ticks, decides.
    vi.setSystemTime(new Date('2026-12-11T09:51:00-04:00'));
    act(() => {
      fireEvent(document, new Event('visibilitychange'));
    });

    expect(await screen.findByText('Para el descanso:')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveAccessibleName('Descanso, quedan 9:00');
    expect(focusMinutes(useDayLogStore.getState().logs.d01)).toBe(50);

    await userEvent.click(screen.getByRole('button', { name: 'Sí' }));
    expect(useDayLogStore.getState().logs.d01.events.at(-1)).toMatchObject({ kind: 'focus', outcome: 'si' });
  });
});
