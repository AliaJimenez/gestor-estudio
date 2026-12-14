import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCardsStore } from '../store/cardsStore';
import { useDayLogStore } from '../store/dayLogStore';
import { usePomodoroStore } from '../store/pomodoroStore';
import { syncEngine } from './engine';
import { syncServer, useSyncConfig } from './syncConfig';
import type { AlertEvent } from './alerts';

/** In-memory stand-in for the sync server (same API as sync/src/index.ts). */
class FakeServer {
  docs: Record<string, { value: string; rev: number; updatedAt: number; deviceId: string }> = {};
  rev = 0;
  schedule: AlertEvent[] = [];
  sockets: FakeSocket[] = [];

  fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const ok = (data: unknown) => new Response(JSON.stringify(data), { status: 200 });
    if (method === 'GET' && url.pathname === '/v1/state') return ok({ docs: this.docs });
    if (method === 'PUT' && url.pathname.startsWith('/v1/docs/')) {
      const name = decodeURIComponent(url.pathname.slice('/v1/docs/'.length));
      this.docs[name] = { ...body, rev: ++this.rev };
      return ok({ rev: this.rev });
    }
    if (method === 'PUT' && url.pathname === '/v1/schedule') {
      this.schedule = body.events;
      return ok({ pending: body.events.length });
    }
    return new Response('{}', { status: 404 });
  };

  /** Simulates another device writing a document. */
  pushFromOtherDevice(name: string, value: string) {
    const doc = { value, rev: ++this.rev, updatedAt: Date.now(), deviceId: 'phone' };
    this.docs[name] = doc;
    for (const s of this.sockets) s.onmessage?.({ data: JSON.stringify({ type: 'doc', name, doc }) } as MessageEvent);
  }
}

class FakeSocket {
  readyState = 1;
  onmessage: ((e: MessageEvent) => void) | null = null;
  onclose: (() => void) | null = null;
  send() {}
  close() {
    this.readyState = 3;
  }
}

let server: FakeServer;
const flush = async (ms = 1000) => {
  await vi.advanceTimersByTimeAsync(ms);
};

beforeEach(() => {
  vi.useFakeTimers();
  server = new FakeServer();
  syncServer.url = 'https://sync.test';
  syncEngine.fetchImpl = server.fetch as typeof fetch;
  syncEngine.socketFactory = () => {
    const s = new FakeSocket();
    server.sockets.push(s);
    return s as unknown as WebSocket;
  };
  useSyncConfig.setState({ key: undefined, knownRevs: {}, dirty: {}, pushEnabled: false, status: 'apagado' });
  syncEngine.start();
});

afterEach(() => {
  syncEngine.dispose();
  syncServer.url = '';
  useSyncConfig.setState({ key: undefined, knownRevs: {}, dirty: {} });
  vi.useRealTimers();
});

describe('sync engine', () => {
  it('creating a space uploads this device data (the laptop where you already started)', async () => {
    useCardsStore.getState().add('¿unknown?', 'Un any seguro');
    await syncEngine.createSpace('k'.repeat(43));
    expect(useSyncConfig.getState().status).toBe('conectado');
    expect(JSON.parse(server.docs['gestor-estudio:cards'].value).state.cards[0].front).toBe('¿unknown?');
    expect(server.docs['gestor-estudio:calendar']).toBeDefined();
  });

  it('joining takes the space data (the phone gets what you did on the laptop)', async () => {
    server.docs['gestor-estudio:cards'] = {
      value: JSON.stringify({ state: { cards: [{ id: '1', front: 'Desde la PC', back: 'x' }] }, version: 1 }),
      rev: 1,
      updatedAt: 1,
      deviceId: 'pc',
    };
    server.rev = 1;
    await syncEngine.join('k'.repeat(43), 'adopt-remote');
    expect(useCardsStore.getState().cards.map((c) => c.front)).toEqual(['Desde la PC']);
  });

  it('applies changes from the other device live, without echoing them back', async () => {
    await syncEngine.createSpace('k'.repeat(43));
    const revBefore = server.rev;
    server.pushFromOtherDevice(
      'gestor-estudio:day-logs',
      JSON.stringify({ state: { logs: { d01: { actualStart: 600, events: [], compressBreaks: false } } }, version: 1 }),
    );
    await flush();
    expect(useDayLogStore.getState().logs.d01.actualStart).toBe(600);
    expect(server.rev).toBe(revBefore + 1); // nothing was re-uploaded
  });

  it('uploads local changes shortly after they happen', async () => {
    await syncEngine.createSpace('k'.repeat(43));
    useDayLogStore.getState().setStart('d01', 540);
    expect(useSyncConfig.getState().dirty['gestor-estudio:day-logs']).toBeDefined();
    await flush();
    expect(JSON.parse(server.docs['gestor-estudio:day-logs'].value).state.logs.d01.actualStart).toBe(540);
    expect(useSyncConfig.getState().dirty['gestor-estudio:day-logs']).toBeUndefined();
  });

  it('keeps changes made offline and uploads them on reconnect', async () => {
    await syncEngine.createSpace('k'.repeat(43));
    syncEngine.fetchImpl = (async () => {
      throw new Error('offline');
    }) as typeof fetch;
    useCardsStore.getState().add('Offline', 'sí');
    await flush();
    expect(useSyncConfig.getState().dirty['gestor-estudio:cards']).toBeDefined();
    syncEngine.fetchImpl = server.fetch as typeof fetch;
    await syncEngine.connect('merge');
    expect(JSON.parse(server.docs['gestor-estudio:cards'].value).state.cards.map((c: { front: string }) => c.front)).toEqual([
      'Offline',
    ]);
  });

  it('sends the Pomodoro end times to the server so every device is notified', async () => {
    await syncEngine.createSpace('k'.repeat(43));
    vi.setSystemTime(new Date('2026-12-14T09:00:00-04:00'));
    usePomodoroStore.getState().prepare('d01', 'd01-b1', [
      { kind: 'enfoque', minutes: 50, cycle: 1 },
      { kind: 'descanso', minutes: 10, cycle: 1 },
    ]);
    usePomodoroStore.getState().begin('leer');
    await flush();
    expect(server.schedule.map((e) => e.title)).toEqual(['Fin del enfoque 1 de 1', 'Fin del descanso']);
    expect(server.schedule[0].at).toBe(new Date('2026-12-14T09:50:00-04:00').getTime());
  });
});
