import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';

/** Sets the clock to a local (UTC-4) date and time. */
function setLocalTime(date: string, time: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(`${date}T${time}:00-04:00`));
}

const renderToday = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <AppRoutes />
    </MemoryRouter>,
  );

afterEach(() => vi.useRealTimers());

describe('Today screen', () => {
  it('recalculates the whole day from "Empecé a las…" (start 10:00 -> end 17:00)', async () => {
    setLocalTime('2026-12-14', '10:30');
    renderToday();
    expect(screen.getByRole('heading', { name: 'Día 1' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Empecé a las…' }));
    const input = screen.getByLabelText('Hora real de inicio');
    await userEvent.clear(input);
    await userEvent.type(input, '10:00');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));

    expect(screen.getByLabelText('Hora de fin proyectada 17:00')).toBeInTheDocument();
    expect(screen.getByText('Vas 1 h tarde')).toBeInTheDocument();
    expect(screen.getAllByText('10:00–12:00').length).toBeGreaterThan(0); // current block card + timeline
    expect(screen.getAllByText('12:15–14:45').length).toBeGreaterThan(0);
  });

  it('"Terminé este bloque" moves on to the break and the next block', async () => {
    setLocalTime('2026-12-14', '09:00');
    renderToday();
    await userEvent.click(screen.getByRole('button', { name: 'Empecé ahora' }));
    expect(screen.getByText('Vas a tiempo')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Terminé este bloque' }));
    expect(screen.getByText('Descanso')).toBeInTheDocument();
    expect(screen.getByText(/Siguiente: Total TypeScript 1–9/)).toBeInTheDocument();
  });

  it('a silent Monday shows up on Tuesday with a notice and Deshacer', async () => {
    setLocalTime('2026-12-15', '08:00');
    renderToday();
    expect(
      screen.getByText('Moví tu Día 1 del lun 14 dic al mar 15 dic porque no registraste actividad.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Día 1' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect(screen.getByRole('heading', { name: 'Día 2' })).toBeInTheDocument();
    expect(screen.getByText('Día 1 (lun 14 dic) quedó pendiente.')).toBeInTheDocument();
  });

  it('shows rest on a day off with the jornadas left', () => {
    setLocalTime('2026-12-19', '10:00'); // Saturday
    renderToday();
    expect(screen.getByRole('heading', { name: 'Descanso' })).toBeInTheDocument();
    expect(screen.getByText(/Faltan/)).toHaveTextContent('Faltan 14 jornadas.');
  });
});

describe('Before the plan starts', () => {
  it('says when the plan begins', () => {
    setLocalTime('2026-12-11', '10:00');
    renderToday();
    expect(screen.getByRole('heading', { name: 'El plan empieza el lunes 14 de diciembre' })).toBeInTheDocument();
  });
});
