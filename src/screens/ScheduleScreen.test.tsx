import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

describe('Schedule screen', () => {
  beforeEach(() => {
    // Only fake Date: user-event relies on real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-11T13:00:00Z')); // Fri Dec 11, 09:00 local
  });
  afterEach(() => vi.useRealTimers());

  it('shows the current week with free days in gray', async () => {
    render(
      <MemoryRouter initialEntries={['/horario']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Horario' })).toBeInTheDocument();
    expect(screen.getByText('7 dic – 11 dic')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    expect(screen.getByText('21 dic – 25 dic')).toBeInTheDocument();
    expect(screen.getAllByText('Libre')).toHaveLength(2); // Dec 24 and 25
  });

  it('opens Friday 11 at 09:00 with resources in order and study steps', async () => {
    render(
      <MemoryRouter initialEntries={['/horario']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('link', { name: /Teoría, viernes 11 de diciembre, 09:00 a 11:00/ }));

    expect(screen.getByRole('heading', { level: 1, name: 'TypeScript base' })).toBeInTheDocument();

    const resources = screen.getByRole('heading', { name: 'Recursos en orden' }).parentElement!;
    const boxes = within(resources).getAllByRole('checkbox');
    expect(boxes.map((b) => b.closest('label')?.querySelector('span span')?.textContent)).toEqual([
      '1. TypeScript para programadores de JavaScript',
      '2. TypeScript Handbook: Everyday Types',
      '3. Curso de TypeScript (video, YouTube)',
      "4. Total TypeScript: Beginner's TypeScript",
    ]);
    expect(within(resources).getAllByRole('link')[0]).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('heading', { name: 'Pomodoro' })).toBeInTheDocument();

    expect(screen.getByRole('heading', { name: 'Cómo estudiarlo' })).toBeInTheDocument();
    expect(screen.getByText(/método Cornell/)).toBeInTheDocument();
  });
});
