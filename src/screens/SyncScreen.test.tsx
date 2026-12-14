import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AppRoutes } from '../App';
import { useCardsStore } from '../store/cardsStore';
import { syncEngine } from '../sync/engine';
import { syncServer, useSyncConfig } from '../sync/syncConfig';

/** Minimal fake of the sync server (state + docs). */
function fakeServer(initialDocs: Record<string, { value: string; rev: number; updatedAt: number; deviceId: string }> = {}) {
  const docs = { ...initialDocs };
  let rev = Object.keys(docs).length;
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    if (method === 'GET' && url.pathname === '/v1/state') return new Response(JSON.stringify({ docs }));
    if (method === 'PUT' && url.pathname.startsWith('/v1/docs/')) {
      const name = decodeURIComponent(url.pathname.slice(9));
      docs[name] = { ...JSON.parse(String(init!.body)), rev: ++rev };
      return new Response(JSON.stringify({ rev }));
    }
    return new Response(JSON.stringify({}));
  }) as typeof fetch;
  return { docs, fetchImpl };
}

class SilentSocket {
  readyState = 1;
  onmessage = null;
  onclose = null;
  send() {}
  close() {}
}

const renderAt = (path: string) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
    </MemoryRouter>,
  );

beforeEach(() => {
  syncServer.url = 'https://sync.test';
  syncEngine.socketFactory = () => new SilentSocket() as unknown as WebSocket;
  useSyncConfig.setState({ key: undefined, knownRevs: {}, dirty: {}, pushEnabled: false, status: 'apagado' });
});

afterEach(() => {
  syncEngine.dispose();
  syncServer.url = '';
  useSyncConfig.setState({ key: undefined, knownRevs: {}, dirty: {}, status: 'apagado' });
});

describe('Sync screens', () => {
  it('creates a space on the laptop and shows the link to scan', async () => {
    const server = fakeServer();
    syncEngine.fetchImpl = server.fetchImpl;
    useCardsStore.getState().add('Hecho en la PC', 'sí');
    renderAt('/sincronizar');

    await userEvent.click(screen.getByRole('button', { name: 'Crear espacio con este dispositivo' }));
    expect(await screen.findByText('Sincronizado')).toBeInTheDocument();
    expect(server.docs['gestor-estudio:cards'].value).toContain('Hecho en la PC');

    await userEvent.click(screen.getByRole('button', { name: 'Mostrar código QR y enlace' }));
    expect(screen.getByText(/#\/vincular\?k=[A-Za-z0-9_-]{43}$/)).toBeInTheDocument();
  });

  it('links the phone from the link and brings the laptop data', async () => {
    const server = fakeServer({
      'gestor-estudio:cards': {
        value: JSON.stringify({ state: { cards: [{ id: '1', front: 'Hecho en la PC', back: 'sí' }] }, version: 1 }),
        rev: 1,
        updatedAt: 1,
        deviceId: 'pc',
      },
    });
    syncEngine.fetchImpl = server.fetchImpl;
    renderAt(`/vincular?k=${'k'.repeat(43)}`);

    await userEvent.click(screen.getByRole('button', { name: 'Vincular y usar los datos del otro dispositivo' }));
    expect(await screen.findByRole('heading', { name: 'Sincronizar dispositivos' })).toBeInTheDocument();
    expect(useCardsStore.getState().cards.map((c) => c.front)).toEqual(['Hecho en la PC']);
  });

  it('rejects a broken link', () => {
    renderAt('/vincular?k=corto');
    expect(screen.getByRole('heading', { name: 'Enlace no válido' })).toBeInTheDocument();
  });
});
