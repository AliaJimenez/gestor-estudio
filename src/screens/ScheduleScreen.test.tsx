import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

describe('Schedule screen', () => {
  beforeEach(() => {
    // Only fake Date: user-event relies on real timers.
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-14T13:00:00Z')); // Mon Dec 14, 09:00 local
  });
  afterEach(() => vi.useRealTimers());

  it('shows the week as a strip of days and today as an agenda (phone view)', async () => {
    render(
      <MemoryRouter initialEntries={['/horario']}>
        <AppRoutes />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Horario' })).toBeInTheDocument();
    expect(screen.getByText('14 dic – 20 dic')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Lunes 14 de diciembre, Día 1' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('heading', { name: 'Día 1' })).toBeInTheDocument();
    expect(screen.getByText('Pausa 15 min')).toBeInTheDocument();
    expect(screen.getByText('Almuerzo 45 min')).toBeInTheDocument();

    // The half day shows only Teoría and is labelled.
    await userEvent.click(screen.getByRole('tab', { name: /Miércoles 16 de diciembre/ }));
    expect(screen.getByText('Media jornada')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /miércoles 16 de diciembre/ })).toHaveLength(1);

    // Day 4 carries the rest of Day 3 as recovery.
    await userEvent.click(screen.getByRole('tab', { name: /Jueves 17 de diciembre/ }));
    expect(screen.getAllByRole('link', { name: /jueves 17 de diciembre/ })).toHaveLength(5); // 3 recovered + 2 own
    expect(screen.getAllByText('recuperación de Día 3').length).toBeGreaterThan(0); // short blocks hide the label

    await userEvent.click(screen.getByRole('button', { name: 'Semana siguiente' }));
    expect(screen.getByText('21 dic – 27 dic')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Jueves 24 de diciembre, libre' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Viernes 25 de diciembre, libre' }));
    expect(screen.getByText('Día sin estudio. Descansa.')).toBeInTheDocument();
  });

  it('opens Monday 14 at 09:00 with resources in order and study steps', async () => {
    render(
      <MemoryRouter initialEntries={['/horario']}>
        <AppRoutes />
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole('link', { name: /Teoría, lunes 14 de diciembre, 09:00 a 11:00/ }));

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
