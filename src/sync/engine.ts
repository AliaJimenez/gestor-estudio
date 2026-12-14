import { localDate } from '../domain/time';
import { jornadaOnDate } from '../domain/jornada';
import { useCalendarStore } from '../store/calendarStore';
import { useCardsStore } from '../store/cardsStore';
import { useClosureStore } from '../store/closureStore';
import { useDayLogStore } from '../store/dayLogStore';
import { useJournalStore } from '../store/journalStore';
import { useMockStore } from '../store/mockStore';
import { usePomodoroStore } from '../store/pomodoroStore';
import { useSettingsStore } from '../store/settingsStore';
import { useStudyStore } from '../store/studyStore';
import { useGameStore } from '../store/gameStore';
import { computeAlerts } from './alerts';
import { planConnect, type ConnectMode, type ServerDoc } from './merge';
import { syncServer, useSyncConfig } from './syncConfig';

/*
 * Keeps this device's stores in sync with the space on the server.
 *
 *   - Every persisted store is one document (its saved JSON in localStorage).
 *   - A local change marks the document "dirty" and uploads it shortly after.
 *   - Changes from other devices arrive over a WebSocket and are written into
 *     localStorage, then the store re-reads it (persist.rehydrate).
 *   - After changes to the Pomodoro or the day, the list of pending notifications
 *     is recomputed and sent to the server, which sends them at the right time.
 *
 * Works offline: dirty documents are uploaded on the next connection (see merge.ts).
 */

interface SyncedStore {
  persist: { getOptions: () => { name?: string }; rehydrate: () => Promise<void> | void };
  subscribe: (listener: () => void) => () => void;
  setState: (partial: Record<string, never>) => void;
}

const STORES: SyncedStore[] = [
  useCalendarStore,
  useDayLogStore,
  useCardsStore,
  useClosureStore,
  useJournalStore,
  useMockStore,
  useStudyStore,
  useSettingsStore,
  usePomodoroStore,
  useGameStore,
];

const storeName = (s: SyncedStore) => s.persist.getOptions().name!;
const byName = new Map(STORES.map((s) => [storeName(s), s]));
export const SYNCED_NAMES = [...byName.keys()];

/** Stores whose changes can move a notification. */
const ALERT_SOURCES = new Set(['gestor-estudio:pomodoro', 'gestor-estudio:day-logs', 'gestor-estudio:calendar']);

const UPLOAD_DELAY_MS = 400;
const ALERTS_DELAY_MS = 800;
const PING_MS = 45_000;

type Fetch = typeof fetch;

class SyncEngine {
  private socket: WebSocket | null = null;
  private applying = new Set<string>();
  private uploadTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private alertsTimer: ReturnType<typeof setTimeout> | undefined;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private pingTimer: ReturnType<typeof setInterval> | undefined;
  private retryDelay = 2000;
  private unsubscribers: (() => void)[] = [];
  private lastAlertsJson = '';
  private connecting = false;
  /** Replaceable for tests. */
  fetchImpl: Fetch = (...args) => fetch(...args);
  socketFactory: (url: string) => WebSocket = (url) => new WebSocket(url);

  get linked(): boolean {
    return !!useSyncConfig.getState().key && !!syncServer.url;
  }

  /** Called once when the app starts. */
  start() {
    if (this.unsubscribers.length === 0) {
      for (const store of STORES) {
        const name = storeName(store);
        this.unsubscribers.push(store.subscribe(() => this.onLocalChange(name)));
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('online', this.onWake);
        document.addEventListener('visibilitychange', this.onWake);
      }
    }
    if (this.linked) void this.connect('merge');
  }

  /** Stops everything (tests, unlinking). */
  stop() {
    this.closeSocket();
    for (const t of this.uploadTimers.values()) clearTimeout(t);
    this.uploadTimers.clear();
    clearTimeout(this.alertsTimer);
    clearTimeout(this.reconnectTimer);
  }

  dispose() {
    this.stop();
    this.unsubscribers.forEach((u) => u());
    this.unsubscribers = [];
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.onWake);
      document.removeEventListener('visibilitychange', this.onWake);
    }
  }

  /** Creates a space from this device: everything here is uploaded. */
  async createSpace(key: string) {
    useSyncConfig.setState({ key, knownRevs: {}, dirty: {} });
    await this.connect('upload');
  }

  /** Links this device to an existing space. */
  async join(key: string, mode: Extract<ConnectMode, 'adopt-remote' | 'upload'>) {
    useSyncConfig.setState({ key, knownRevs: {}, dirty: {} });
    await this.connect(mode);
  }

  async unlink() {
    const { pushEnabled, deviceId } = useSyncConfig.getState();
    if (pushEnabled) await this.request('DELETE', `/v1/push/${deviceId}`).catch(() => undefined);
    this.stop();
    useSyncConfig.setState({ key: undefined, knownRevs: {}, dirty: {}, pushEnabled: false, status: 'apagado', error: undefined });
  }

  /** Marks every synced document as changed now (after restoring a backup, so it wins). */
  markAllDirty() {
    const now = Date.now();
    useSyncConfig.setState({ dirty: Object.fromEntries(SYNCED_NAMES.map((n) => [n, now])) });
  }

  async request(method: string, path: string, body?: unknown): Promise<Response> {
    const { key } = useSyncConfig.getState();
    const response = await this.fetchImpl(`${syncServer.url}${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response;
  }

  // --- connection ------------------------------------------------------------

  async connect(mode: ConnectMode) {
    if (!this.linked || this.connecting) return;
    this.connecting = true;
    useSyncConfig.setState({ status: 'conectando', error: undefined });
    try {
      const { docs } = (await (await this.request('GET', '/v1/state')).json()) as { docs: Record<string, ServerDoc> };
      // A store that never changed has not saved anything yet: save its current state now.
      for (const [name, store] of byName) {
        if (localStorage.getItem(name) !== null) continue;
        this.applying.add(name);
        store.setState({});
        this.applying.delete(name);
      }
      const config = useSyncConfig.getState();
      const local = Object.fromEntries(SYNCED_NAMES.map((n) => [n, localStorage.getItem(n)]));
      const plan = planConnect({ names: SYNCED_NAMES, server: docs, local, knownRevs: config.knownRevs, dirty: config.dirty, mode });

      for (const name of plan.pull) await this.applyRemote(name, docs[name].value, docs[name].rev);
      // Documents already equal on both sides: remember their revision.
      const revs = { ...useSyncConfig.getState().knownRevs };
      for (const [name, doc] of Object.entries(docs)) if (!plan.push.includes(name)) revs[name] = doc.rev;
      useSyncConfig.setState({ knownRevs: revs });
      for (const name of plan.push) await this.upload(name, true);

      this.openSocket();
      this.retryDelay = 2000;
      useSyncConfig.setState({ status: 'conectado', lastSyncAt: Date.now() });
      this.lastAlertsJson = '';
      this.scheduleAlerts();
      if (useSyncConfig.getState().pushEnabled) void this.refreshPushSubscription();
    } catch (error) {
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      useSyncConfig.setState({
        status: offline ? 'sin-conexion' : 'error',
        error: error instanceof Error ? error.message : String(error),
      });
      this.scheduleReconnect();
    } finally {
      this.connecting = false;
    }
  }

  private onWake = () => {
    if (document.visibilityState === 'hidden') return;
    if (this.linked && (!this.socket || this.socket.readyState > 1)) void this.connect('merge');
  };

  private scheduleReconnect() {
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => void this.connect('merge'), this.retryDelay);
    this.retryDelay = Math.min(this.retryDelay * 2, 60_000);
  }

  private openSocket() {
    this.closeSocket();
    const { key, deviceId } = useSyncConfig.getState();
    const url = `${syncServer.url.replace(/^http/, 'ws')}/v1/ws?key=${key}&device=${encodeURIComponent(deviceId)}`;
    const socket = this.socketFactory(url);
    socket.onmessage = (event) => {
      if (event.data === 'pong') return;
      try {
        const message = JSON.parse(String(event.data)) as { type: string; name: string; doc: ServerDoc & { deviceId: string } };
        if (message.type === 'doc') void this.onRemoteDoc(message.name, message.doc);
      } catch {
        // ignore malformed messages
      }
    };
    socket.onclose = () => {
      if (this.socket !== socket) return;
      this.socket = null;
      clearInterval(this.pingTimer);
      if (this.linked) {
        useSyncConfig.setState({ status: 'sin-conexion' });
        this.scheduleReconnect();
      }
    };
    this.socket = socket;
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => {
      if (socket.readyState === 1) socket.send('ping');
    }, PING_MS);
  }

  private closeSocket() {
    clearInterval(this.pingTimer);
    const s = this.socket;
    this.socket = null;
    if (s && s.readyState <= 1) s.close();
  }

  // --- documents --------------------------------------------------------------

  private async onRemoteDoc(name: string, doc: ServerDoc & { deviceId: string }) {
    if (!byName.has(name)) return;
    const config = useSyncConfig.getState();
    if (doc.deviceId === config.deviceId) return;
    const localChange = config.dirty[name];
    // A newer local change is about to be uploaded: keep it.
    if (localChange !== undefined && localChange > doc.updatedAt) return;
    await this.applyRemote(name, doc.value, doc.rev);
    useSyncConfig.setState({ lastSyncAt: Date.now() });
  }

  /** Writes another device's data into this device and lets the store re-read it. */
  private async applyRemote(name: string, value: string, rev: number) {
    const store = byName.get(name);
    if (!store) return;
    this.applying.add(name);
    try {
      localStorage.setItem(name, value);
      await store.persist.rehydrate();
    } finally {
      this.applying.delete(name);
    }
    const { knownRevs, dirty } = useSyncConfig.getState();
    const rest = { ...dirty };
    delete rest[name];
    useSyncConfig.setState({ knownRevs: { ...knownRevs, [name]: rev }, dirty: rest });
    if (ALERT_SOURCES.has(name)) this.scheduleAlerts();
  }

  private onLocalChange(name: string) {
    if (this.applying.has(name) || !this.linked) return;
    const { dirty } = useSyncConfig.getState();
    useSyncConfig.setState({ dirty: { ...dirty, [name]: Date.now() } });
    clearTimeout(this.uploadTimers.get(name));
    this.uploadTimers.set(
      name,
      setTimeout(() => void this.upload(name).catch(() => undefined), UPLOAD_DELAY_MS),
    );
    if (ALERT_SOURCES.has(name)) this.scheduleAlerts();
  }

  private async upload(name: string, throwOnError = false) {
    this.uploadTimers.delete(name);
    const value = localStorage.getItem(name);
    if (value === null || !this.linked) return;
    const { deviceId, dirty } = useSyncConfig.getState();
    const changedAt = dirty[name] ?? Date.now();
    try {
      const { rev } = (await (
        await this.request('PUT', `/v1/docs/${encodeURIComponent(name)}`, { value, updatedAt: changedAt, deviceId })
      ).json()) as { rev: number };
      const current = useSyncConfig.getState();
      const rest = { ...current.dirty };
      // Only clear it if nothing changed again while uploading.
      if (rest[name] === dirty[name]) delete rest[name];
      useSyncConfig.setState({ knownRevs: { ...current.knownRevs, [name]: rev }, dirty: rest, lastSyncAt: Date.now() });
    } catch (error) {
      if (throwOnError) throw error;
      // Stays dirty; uploaded on the next connection.
    }
  }

  // --- notifications -----------------------------------------------------------

  /** Recomputes the pending notifications and sends them if they changed. */
  scheduleAlerts() {
    if (!this.linked) return;
    clearTimeout(this.alertsTimer);
    this.alertsTimer = setTimeout(() => void this.sendAlerts(), ALERTS_DELAY_MS);
  }

  private async sendAlerts() {
    const now = Date.now();
    const today = localDate(new Date(now));
    const jornada = jornadaOnDate(useCalendarStore.getState().placements, today);
    const events = computeAlerts({
      run: usePomodoroStore.getState().run,
      jornada,
      log: jornada ? useDayLogStore.getState().logs[jornada.day.id] : undefined,
      today,
      nowMs: now,
    });
    const json = JSON.stringify(events);
    if (json === this.lastAlertsJson) return;
    try {
      await this.request('PUT', '/v1/schedule', { events });
      this.lastAlertsJson = json;
    } catch {
      // retried on the next change or connection
    }
  }

  // --- push subscription ---------------------------------------------------------

  /** Re-sends this device's push subscription (cheap; keeps the server's copy fresh). */
  async refreshPushSubscription() {
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      const subscription = await registration?.pushManager.getSubscription();
      if (subscription) await this.request('PUT', `/v1/push/${useSyncConfig.getState().deviceId}`, subscription.toJSON());
    } catch {
      // ignore
    }
  }
}

export const syncEngine = new SyncEngine();
