import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { hasActivity } from '../domain/dayLog';
import { useDayLogStore } from '../store/dayLogStore';
import { useStudyStore } from '../store/studyStore';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

afterEach(() => vi.useRealTimers());

describe('Block detail study tools', () => {
  it('checking a resource is saved and counts as activity', async () => {
    renderAt('/bloque/d01/d01-b1');
    expect(screen.getByText('0 de 4 completados')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: /1\. TypeScript para programadores/ }));
    expect(screen.getByText('1 de 4 completados')).toBeInTheDocument();
    expect(hasActivity(useDayLogStore.getState().logs.d01)).toBe(true);
  });

  it('ticks study steps', async () => {
    renderAt('/bloque/d01/d01-b2');
    await userEvent.click(screen.getByRole('checkbox', { name: /Escribe el código desde cero/ }));
    expect(useStudyStore.getState().steps['d01-b2']).toEqual([1]);
  });

  it('autosaves notes after a short pause', () => {
    vi.useFakeTimers();
    renderAt('/bloque/d01/d01-b1');
    const notes = screen.getByLabelText('Notas del bloque');
    // fireEvent instead of userEvent: simpler with fake timers.
    fireEvent.change(notes, { target: { value: 'unknown es más seguro que any' } });
    expect(screen.getByText('Guardando…')).toBeInTheDocument();
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(screen.getByText('Guardado')).toBeInTheDocument();
    expect(useStudyStore.getState().notes['d01-b1']).toBe('unknown es más seguro que any');
  });
});

describe('Progress screen', () => {
  it('shows totals, phases and the streak', () => {
    useDayLogStore.setState({
      logs: {
        d01: {
          actualStart: 540,
          compressBreaks: false,
          activeDates: ['2026-12-11'],
          events: [{ kind: 'blockDone', blockId: 'd01-b1', at: 660 }],
        },
      },
    });
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-11T18:00:00-04:00'));
    renderAt('/progreso');
    expect(screen.getByText('2%')).toBeInTheDocument(); // 1 of 53 blocks
    expect(screen.getByText('1 día')).toBeInTheDocument();
    expect(screen.getByText('2 h')).toBeInTheDocument(); // 09:00 -> 11:00
    expect(screen.getByRole('progressbar', { name: 'Avance de TypeScript' })).toHaveAttribute('aria-valuenow', '13');
  });
});
