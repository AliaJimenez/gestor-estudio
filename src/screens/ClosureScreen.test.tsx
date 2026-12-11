import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppRoutes } from '../App';
import { PLAN } from '../data/plan';
import { blocksOf } from '../domain/reschedule';
import { useCalendarStore } from '../store/calendarStore';
import { useCardsStore } from '../store/cardsStore';
import { useClosureStore } from '../store/closureStore';
import { useDayLogStore } from '../store/dayLogStore';
import { useJournalStore } from '../store/journalStore';

const day1 = PLAN[0];

function finishAllBlocks() {
  useDayLogStore.setState({
    logs: {
      d01: {
        actualStart: 540,
        compressBreaks: false,
        events: day1.blocks.map((b, i) => ({ kind: 'blockDone' as const, blockId: b.id, at: 600 + i * 60 })),
      },
    },
  });
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

async function rateAll(value: string, overrides: Record<string, string> = {}) {
  for (const block of day1.blocks) {
    const group = screen.getByRole('group', { name: block.title });
    await userEvent.click(within(group).getByRole('radio', { name: overrides[block.title] ?? value }));
  }
  await userEvent.click(within(screen.getByRole('group', { name: 'Energía del día' })).getByRole('radio', { name: '4' }));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-11T17:00:00-04:00'));
  // jsdom has no canvas: return no context (the component handles it).
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Day closure', () => {
  it('is not available until every block is finished', () => {
    renderAt('/cierre/d01');
    expect(screen.getByText(/El cierre se activa cuando terminas todos los bloques/)).toBeInTheDocument();
  });

  it('Today offers "Cerrar el día" once all blocks are done', () => {
    finishAllBlocks();
    renderAt('/');
    expect(screen.getByRole('link', { name: 'Cerrar el día' })).toHaveAttribute('href', '/cierre/d01');
  });

  it('cannot close without the minimum; writing 300 characters is enough', async () => {
    finishAllBlocks();
    renderAt('/cierre/d01');
    const close = screen.getByRole('button', { name: 'Cerrar el día' });
    await rateAll('4');
    expect(close).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Escribe tu explicación'), { target: { value: 'x'.repeat(299) } });
    expect(screen.getByText('299 de 300 caracteres')).toBeInTheDocument();
    expect(close).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Escribe tu explicación'), { target: { value: 'x'.repeat(300) } });
    expect(close).toBeEnabled();
    expect(useDayLogStore.getState().logs.d01.closedAt).toBeUndefined(); // still not completed

    await userEvent.click(close);
    expect(screen.getByRole('heading', { name: 'Día 1 completado' })).toBeInTheDocument();
    expect(useDayLogStore.getState().logs.d01.closedAt).toBeDefined();
    expect(useClosureStore.getState().closures.d01).toMatchObject({ energy: 4, text: 'x'.repeat(300) });
  });

  it('weak topics suggest cards to approve and add a 10-minute reinforcement', async () => {
    finishAllBlocks();
    renderAt('/cierre/d01');
    fireEvent.change(screen.getByLabelText('Escribe tu explicación'), { target: { value: 'y'.repeat(320) } });
    await rateAll('4', { 'TypeScript base': '2' });
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar el día' }));

    expect(screen.getByText(/Añadí un bloque de refuerzo de 10 minutos/)).toBeInTheDocument();
    expect(blocksOf(useCalendarStore.getState().placements, 'd02')[0]).toMatchObject({
      title: 'Refuerzo: TypeScript base',
      durationMin: 10,
    });

    expect(screen.getByLabelText('Frente')).toHaveValue('Explica sin mirar: TypeScript base');
    await userEvent.click(screen.getByRole('button', { name: 'Aprobar' }));
    expect(useCardsStore.getState().cards[0]).toMatchObject({ front: 'Explica sin mirar: TypeScript base', dayId: 'd01' });
  });

  it('one handwritten page counts as an answer', async () => {
    finishAllBlocks();
    renderAt('/cierre/d01');
    await userEvent.click(screen.getByRole('tab', { name: /A mano/ }));
    const canvas = screen.getByRole('img', { name: /Página 1 de 1/ });
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 40, clientY: 30, pointerId: 1 });
    fireEvent.pointerUp(canvas, { pointerId: 1 });
    expect(screen.getByRole('tab', { name: /A mano/ })).toHaveTextContent('listo');
    expect(useClosureStore.getState().drafts.d01.pages[0].hasStrokes).toBe(true);
  });

  it('a 90-second recording counts as an answer', async () => {
    class FakeMediaRecorder {
      static isTypeSupported = () => true;
      state = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((e: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['v']) });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', FakeMediaRecorder);
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [] }) },
    });
    URL.createObjectURL = vi.fn(() => 'blob:x');
    URL.revokeObjectURL = vi.fn();

    finishAllBlocks();
    renderAt('/cierre/d01');
    await userEvent.click(screen.getByRole('tab', { name: /Hablar/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Grabar' }));
    act(() => vi.setSystemTime(new Date('2026-12-11T17:01:31-04:00')));
    await userEvent.click(await screen.findByRole('button', { name: 'Terminar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Guardar grabación' }));
    expect(await screen.findByText(/Grabación 1 · 1:31/)).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Hablar/ })).toHaveTextContent('listo');
  });
});

describe('Journal and errors', () => {
  it('shows closures in the diary', () => {
    useClosureStore.setState({
      closures: {
        d01: {
          dayId: 'd01',
          closedAt: '2026-12-11T21:00:00Z',
          questions: ['¿Qué aprendiste?'],
          text: 'Aprendí los tipos básicos.',
          transcript: '',
          audioIds: [],
          pageIds: [],
          ratings: [{ blockId: 'd01-b1', title: 'TypeScript base', rating: 4 }],
          energy: 4,
          focusHours: 5.5,
          englishLine: 'Today I learned TypeScript basics.',
        },
      },
    });
    renderAt('/diario');
    expect(screen.getByText('Aprendí los tipos básicos.')).toBeInTheDocument();
    expect(screen.getByText('“Today I learned TypeScript basics.”')).toBeInTheDocument();
  });

  it('logs an error, filters by topic and turns it into a card', async () => {
    renderAt('/diario');
    await userEvent.click(screen.getByRole('tab', { name: 'Errores' }));
    await userEvent.type(screen.getByLabelText('Tema'), 'React');
    await userEvent.type(screen.getByLabelText('Qué falló'), 'Bucle infinito en useEffect');
    await userEvent.type(screen.getByLabelText('Causa'), 'Objeto nuevo en las dependencias');
    await userEvent.type(screen.getByLabelText('Cómo se arregló'), 'useMemo');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar error' }));

    expect(useJournalStore.getState().errors).toHaveLength(1);
    expect(screen.getByRole('option', { name: 'React' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Convertir en tarjeta' }));
    expect(useCardsStore.getState().cards[0].back).toBe('Causa: Objeto nuevo en las dependencias\nArreglo: useMemo');
    expect(screen.getByRole('button', { name: 'Tarjeta creada' })).toBeDisabled();
  });
});
