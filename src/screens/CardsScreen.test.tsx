import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { AppRoutes } from '../App';
import { useCardsStore } from '../store/cardsStore';

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

describe('Cards screen', () => {
  it('creates a card, reviews it and schedules it for tomorrow', async () => {
    renderAt('/tarjetas');
    await userEvent.click(screen.getByRole('button', { name: 'Nueva tarjeta' }));
    await userEvent.type(screen.getByLabelText('Frente (pregunta)'), '¿unknown o any?');
    await userEvent.type(screen.getByLabelText('Reverso (respuesta)'), 'unknown obliga a comprobar el tipo');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar tarjeta' }));

    expect(screen.getByText('pendientes hoy', { exact: false })).toHaveTextContent('1 pendientes hoy · 1 en total');
    await userEvent.click(screen.getByRole('button', { name: 'Repasar ahora (1)' }));
    expect(screen.getByText('¿unknown o any?')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar respuesta' }));

    const grades = within(screen.getByRole('group', { name: '¿Cómo te fue?' }));
    expect(grades.getByRole('button', { name: /Bien/ })).toHaveTextContent('Bien1 día');
    await userEvent.click(grades.getByRole('button', { name: /Bien/ }));

    expect(screen.getByText('Terminaste el repaso de hoy.')).toBeInTheDocument();
    expect(useCardsStore.getState().cards[0]).toMatchObject({ intervalDays: 1, reps: 1 });
  });

  it('"Otra vez" keeps the card in the session', async () => {
    useCardsStore.getState().add('Rust: &str', 'Préstamo de un string');
    renderAt('/tarjetas');
    await userEvent.click(screen.getByRole('button', { name: 'Repasar ahora (1)' }));
    await userEvent.click(screen.getByRole('button', { name: 'Mostrar respuesta' }));
    await userEvent.click(screen.getByRole('button', { name: /Otra vez/ }));
    expect(screen.getByText('Rust: &str')).toBeInTheDocument();
    expect(screen.getByText('Quedan 1')).toBeInTheDocument();
  });

  it('imports an Anki CSV file', async () => {
    renderAt('/tarjetas');
    const file = new File(['#separator:Comma\nJOIN,Une tablas\n"a, b",c\n'], 'anki.csv', { type: 'text/csv' });
    await userEvent.upload(screen.getByLabelText('Archivo CSV para importar'), file);
    expect(await screen.findByText('Importé 2 tarjetas.')).toBeInTheDocument();
    expect(useCardsStore.getState().cards.map((c) => c.front)).toEqual(['JOIN', 'a, b']);
  });

  it('shows the due count on the game screen', async () => {
    useCardsStore.getState().add('HTTP 404', 'No encontrado');
    renderAt('/');
    expect(screen.getByRole('link', { name: /Tarjetas pendientes hoy/ })).toHaveTextContent('Tarjetas pendientes hoy: 1');
  });
});
