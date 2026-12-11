import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { getBlob } from '../storage/idb';
import { useMockStore } from '../store/mockStore';

/** Minimal stand-in for the browser's MediaRecorder. */
class FakeMediaRecorder {
  static isTypeSupported = () => true;
  state: 'inactive' | 'recording' | 'paused' = 'inactive';
  mimeType = 'audio/webm';
  ondataavailable: ((e: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  start() {
    this.state = 'recording';
  }
  pause() {
    this.state = 'paused';
  }
  resume() {
    this.state = 'recording';
  }
  stop() {
    this.state = 'inactive';
    this.ondataavailable?.({ data: new Blob(['voz'], { type: 'audio/webm' }) });
    this.onstop?.();
  }
}

function setMicrophone(available: boolean) {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: available
        ? vi.fn().mockResolvedValue({ getTracks: () => [{ stop() {} }] })
        : vi.fn().mockRejectedValue(new Error('denied')),
    },
  });
}

const T0 = new Date('2026-12-11T15:00:00-04:00').getTime();

beforeEach(() => {
  vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
  URL.createObjectURL = vi.fn(() => 'blob:fake');
  URL.revokeObjectURL = vi.fn();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  vi.spyOn(Math, 'random').mockReturnValue(0); // first question of the pool
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const renderMock = () =>
  render(
    <MemoryRouter initialEntries={['/simulacro']}>
      <AppRoutes />
    </MemoryRouter>,
  );

describe('Mock interview', () => {
  it('draws a question, records the answer, scores it and saves audio to IndexedDB', async () => {
    setMicrophone(true);
    renderMock();
    await userEvent.click(screen.getByRole('radio', { name: 'Inglés' }));
    await userEvent.click(screen.getByRole('button', { name: 'Sortear pregunta' }));
    expect(screen.getByText('Tell me about yourself in two minutes.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Empezar a responder' }));
    expect(await screen.findByText('Grabando')).toBeInTheDocument();

    act(() => vi.setSystemTime(T0 + 95_000)); // 5 s over the limit
    await userEvent.click(screen.getByRole('button', { name: 'Terminar' }));

    expect(await screen.findByLabelText('Escuchar mi respuesta')).toBeInTheDocument();
    const save = screen.getByRole('button', { name: 'Guardar' });
    expect(save).toBeDisabled(); // the rubric is required

    for (const legend of ['Claridad', 'Estructura', 'Ejemplo concreto', 'Tiempo']) {
      const group = screen.getByRole('group', { name: new RegExp(`^${legend}`) });
      await userEvent.click(within(group).getByRole('radio', { name: '4' }));
    }
    await userEvent.click(save);

    expect(await screen.findByText('Guardado. Promedio: 4.0 de 5.')).toBeInTheDocument();
    const [attempt] = useMockStore.getState().attempts;
    expect(attempt).toMatchObject({ questionId: 'eng-01', durationSec: 95, category: 'ingles' });
    // fake-indexeddb cannot clone jsdom Blobs faithfully; checking that the record exists is enough here.
    expect(await getBlob('audio', attempt.audioId!)).toBeDefined();

    await userEvent.click(screen.getByRole('tab', { name: 'Historial' }));
    expect(screen.getByText('Tu progreso (1 respuestas)')).toBeInTheDocument();
  });

  it('still works without a microphone', async () => {
    setMicrophone(false);
    renderMock();
    await userEvent.click(screen.getByRole('button', { name: 'Sortear pregunta' }));
    await userEvent.click(screen.getByRole('button', { name: 'Empezar a responder' }));
    expect(await screen.findByText(/No pude usar el micrófono/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Responder sin grabar' }));
    expect(screen.getByText('Sin grabación')).toBeInTheDocument();
  });

  it('edits the question bank', async () => {
    renderMock();
    await userEvent.click(screen.getByRole('tab', { name: 'Banco de preguntas' }));
    expect(screen.getByRole('radio', { name: 'Técnicas (20)' })).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/Nueva pregunta/), '¿Qué es un closure?');
    await userEvent.click(screen.getByRole('button', { name: 'Añadir' }));
    expect(screen.getByRole('radio', { name: 'Técnicas (21)' })).toBeInTheDocument();
    expect(screen.getByText('¿Qué es un closure?')).toBeInTheDocument();
  });

  it('a full session has 8 questions and a 45-minute clock', async () => {
    renderMock();
    await userEvent.click(screen.getByRole('button', { name: 'Empezar simulacro de 45 minutos' }));
    expect(screen.getByText('Pregunta 1 de 8')).toBeInTheDocument();
    expect(screen.getByLabelText('Tiempo del simulacro')).toHaveTextContent('45:00');
  });
});
