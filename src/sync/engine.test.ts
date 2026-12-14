import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useCardsStore } from '../store/cardsStore';
import { useGameStore } from '../store/gameStore';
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
      'gestor-estudio:game',
      JSON.stringify({ state: { done: {}, xpByDay: { '2026-12-14': 12 }, bestCombo: 3, capLang: 'es', muted: false }, version: 1 }),
    );
    await flush();
    expect(useGameStore.getState().xpByDay['2026-12-14']).toBe(12);
    expect(server.rev).toBe(revBefore + 1); // nothing was re-uploaded
  });

  it('uploads local changes shortly after they happen', async () => {
    await syncEngine.createSpace('k'.repeat(43));
    useGameStore.getState().addXp(7);
    expect(useSyncConfig.getState().dirty['gestor-estudio:game']).toBeDefined();
    await flush();
    expect(JSON.parse(server.docs['gestor-estudio:game'].value).state.xpByDay['2026-12-14']).toBe(7);
    expect(useSyncConfig.getState().dirty['gestor-estudio:game']).toBeUndefined();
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

  it('sends the daily-goal reminders to the server so every device is notified', async () => {
    await syncEngine.createSpace('k'.repeat(43));
    vi.setSystemTime(new Date('2026-12-14T15:00:00-04:00'));
    useGameStore.getState().addXp(10);
    await flush();
    expect(server.schedule.map((e) => e.title)).toContain('Te faltan 20 XP para tu meta');
    expect(server.schedule.find((e) => e.id.startsWith('evening'))?.at).toBe(new Date('2026-12-14T19:00:00-04:00').getTime());
  });
});
