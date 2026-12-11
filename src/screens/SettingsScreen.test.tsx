import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../App';
import { useCalendarStore } from '../store/calendarStore';
import { useSettingsStore } from '../store/settingsStore';

const renderSettings = () =>
  render(
    <MemoryRouter initialEntries={['/ajustes']}>
      <AppRoutes />
    </MemoryRouter>,
  );

afterEach(() => {
  useSettingsStore.setState({ theme: 'sistema', dayLimitMin: 20 * 60 });
  delete document.documentElement.dataset.theme;
});

describe('Settings', () => {
  it('changes the theme on the page', async () => {
    renderSettings();
    await userEvent.click(screen.getByRole('radio', { name: 'Oscuro' }));
    expect(document.documentElement.dataset.theme).toBe('dark');
    await userEvent.click(screen.getByRole('radio', { name: 'Como el teléfono' }));
    expect(document.documentElement.dataset.theme).toBeUndefined();
  });

  it('saves the daily limit, the deadline and extra Saturdays', async () => {
    renderSettings();
    const limit = screen.getByLabelText(/Hora límite del día/);
    await userEvent.clear(limit);
    await userEvent.type(limit, '19:30');
    await userEvent.click(screen.getAllByRole('button', { name: 'Guardar' })[0]);
    expect(useSettingsStore.getState().dayLimitMin).toBe(19 * 60 + 30);

    const deadline = screen.getByLabelText(/Fecha límite de la entrevista/);
    await userEvent.clear(deadline);
    await userEvent.type(deadline, '2027-01-08');
    await userEvent.click(screen.getAllByRole('button', { name: 'Guardar' })[1]);
    expect(useCalendarStore.getState().deadline).toBe('2027-01-08');

    await userEvent.click(screen.getByRole('switch', { name: /Sábados extra/ }));
    expect(useCalendarStore.getState().rules.extraSaturdays).toBe(true);
  });

  it('refuses a file that is not a backup', async () => {
    renderSettings();
    const file = new File(['{"hola":1}'], 'otra.json', { type: 'application/json' });
    await userEvent.upload(screen.getByLabelText('Archivo de copia de seguridad'), file);
    expect(await screen.findByText(/no es una copia de seguridad de Gestor de estudio/)).toBeInTheDocument();
  });
});
