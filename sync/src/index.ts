import { DurableObject } from 'cloudflare:workers';
import {
  corsHeaders,
  DOC_KEY_PATTERN,
  keyFromRequest,
  MAX_DOC_BYTES,
  nextAlarmAt,
  normalizeSchedule,
  rememberSent,
  spaceIdFromKey,
  takeDue,
  type AlertEvent,
  type Doc,
} from './space';
import { sendPush, type PushSubscriptionJson, type VapidKeys } from './webpush';

/*
 * Sync server for Gestor de estudio.
 *
 *   Worker  checks the key, applies CORS and forwards each request to the space's Durable Object.
 *   Space   (one Durable Object per key) stores the documents, pushes changes to connected devices
 *           over WebSockets, keeps the devices' push subscriptions and sends scheduled notifications
 *           with a Durable Object alarm.
 *
 * API (Authorization: Bearer <key>; the WebSocket takes ?key=):
 *   GET    /v1/vapid              public VAPID key (no key needed)
 *   GET    /v1/state              every document of the space
 *   PUT    /v1/docs/:name         { value, updatedAt, deviceId } -> { rev }
 *   PUT    /v1/push/:deviceId     a browser push subscription
 *   DELETE /v1/push/:deviceId
 *   PUT    /v1/schedule           { events: AlertEvent[] }  (replaces the pending notifications)
 *   POST   /v1/test-push          sends a test notification to every device
 *   GET    /v1/devices            how many devices are connected now and how many receive push
 *   GET    /v1/ws?key=&device=    live updates
 */

export interface Env {
  SPACE: DurableObjectNamespace<Space>;
  ALLOWED_ORIGINS: string;
  VAPID_PUBLIC_KEY: string;
  VAPID_SUBJECT: string;
  /** Secret: the VAPID private key as JWK JSON. */
  VAPID_PRIVATE_JWK: string;
}

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } });

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim());
    const cors = corsHeaders(request.headers.get('Origin'), allowed);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    if (url.pathname === '/v1/vapid') return json({ publicKey: env.VAPID_PUBLIC_KEY }, 200, cors);
    if (!url.pathname.startsWith('/v1/')) return json({ error: 'not found' }, 404, cors);

    const key = keyFromRequest(request);
    if (!key) return json({ error: 'missing or invalid key' }, 401, cors);

    const stub = env.SPACE.get(env.SPACE.idFromName(await spaceIdFromKey(key)));
    const response = await stub.fetch(request);
    if (response.webSocket) return response; // the upgrade response cannot be re-wrapped
    const headers = new Headers(response.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    return new Response(response.body, { status: response.status, headers });
  },
} satisfies ExportedHandler<Env>;

export class Space extends DurableObject<Env> {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const parts = url.pathname.split('/').filter(Boolean); // ["v1", ...]
    const route = `${request.method} ${parts[1] ?? ''}`;

    try {
      switch (route) {
        case 'GET ws':
          return this.openSocket(url.searchParams.get('device') ?? 'unknown');
        case 'GET state':
          return json({ docs: await this.allDocs() });
        case 'PUT docs':
          return await this.putDoc(decodeURIComponent(parts[2] ?? ''), request);
        case 'PUT push':
          return await this.putSubscription(parts[2] ?? '', request);
        case 'DELETE push':
          return await this.deleteSubscription(parts[2] ?? '');
        case 'PUT schedule':
          return await this.putSchedule(request);
        case 'GET devices':
          return json(await this.devices());
        case 'POST test-push':
          return json({ sent: await this.notifyAll({ title: 'Prueba de sincronización', body: 'Este dispositivo recibe los avisos.', tag: 'test' }) });
        default:
          return json({ error: 'not found' }, 404);
      }
    } catch (error) {
      return json({ error: error instanceof Error ? error.message : 'error' }, 400);
    }
  }

  // --- documents -----------------------------------------------------------

  private async allDocs(): Promise<Record<string, Doc>> {
    const stored = await this.ctx.storage.list<Doc>({ prefix: 'doc:' });
    const docs: Record<string, Doc> = {};
    for (const [k, v] of stored) docs[k.slice(4)] = v;
    return docs;
  }

  private async putDoc(name: string, request: Request): Promise<Response> {
    if (!DOC_KEY_PATTERN.test(name)) return json({ error: 'invalid document name' }, 400);
    const body = (await request.json()) as Partial<Doc>;
    if (typeof body.value !== 'string' || body.value.length > MAX_DOC_BYTES) return json({ error: 'invalid value' }, 400);
    const rev = ((await this.ctx.storage.get<number>('rev')) ?? 0) + 1;
    const doc: Doc = {
      value: body.value,
      rev,
      updatedAt: typeof body.updatedAt === 'number' ? body.updatedAt : Date.now(),
      deviceId: typeof body.deviceId === 'string' ? body.deviceId.slice(0, 64) : 'unknown',
    };
    await this.ctx.storage.put({ rev, [`doc:${name}`]: doc });
    this.broadcast({ type: 'doc', name, doc }, doc.deviceId);
    return json({ rev });
  }

  private async devices(): Promise<{ online: number; push: number }> {
    const online = new Set(this.ctx.getWebSockets().flatMap((ws) => this.ctx.getTags(ws)));
    return { online: online.size, push: Object.keys(await this.subscriptions()).length };
  }

  // --- live updates --------------------------------------------------------

  private openSocket(deviceId: string): Response {
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    // Hibernation API: the object can sleep while sockets stay open (free-tier friendly).
    this.ctx.acceptWebSocket(server, [deviceId.slice(0, 64)]);
    return new Response(null, { status: 101, webSocket: client });
  }

  private broadcast(message: unknown, exceptDevice?: string) {
    const data = JSON.stringify(message);
    for (const ws of this.ctx.getWebSockets()) {
      if (exceptDevice && this.ctx.getTags(ws).includes(exceptDevice)) continue;
      try {
        ws.send(data);
      } catch {
        // socket already closed
      }
    }
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    if (message === 'ping') ws.send('pong');
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 ? 1000 : code, 'bye');
    } catch {
      // already closed
    }
  }

  // --- push notifications --------------------------------------------------

  private async subscriptions(): Promise<Record<string, PushSubscriptionJson>> {
    return (await this.ctx.storage.get<Record<string, PushSubscriptionJson>>('subs')) ?? {};
  }

  private async putSubscription(deviceId: string, request: Request): Promise<Response> {
    const sub = (await request.json()) as PushSubscriptionJson;
    if (!deviceId || typeof sub?.endpoint !== 'string' || !sub.endpoint.startsWith('https://') || !sub.keys?.p256dh || !sub.keys?.auth) {
      return json({ error: 'invalid subscription' }, 400);
    }
    const subs = await this.subscriptions();
    subs[deviceId.slice(0, 64)] = { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth } };
    await this.ctx.storage.put('subs', subs);
    return json({ devices: Object.keys(subs).length });
  }

  private async deleteSubscription(deviceId: string): Promise<Response> {
    const subs = await this.subscriptions();
    delete subs[deviceId];
    await this.ctx.storage.put('subs', subs);
    return json({ devices: Object.keys(subs).length });
  }

  private vapid(): VapidKeys {
    return {
      privateJwk: JSON.parse(this.env.VAPID_PRIVATE_JWK) as JsonWebKey,
      publicKey: this.env.VAPID_PUBLIC_KEY,
      subject: this.env.VAPID_SUBJECT,
    };
  }

  /** Sends one notification to every subscribed device; forgets subscriptions that are gone. */
  private async notifyAll(message: { title: string; body: string; tag: string }): Promise<number> {
    const subs = await this.subscriptions();
    const vapid = this.vapid();
    let sent = 0;
    let changed = false;
    await Promise.all(
      Object.entries(subs).map(async ([deviceId, sub]) => {
        try {
          const result = await sendPush(sub, message, vapid);
          if (result.gone) {
            delete subs[deviceId];
            changed = true;
          } else if (result.status < 300) {
            sent++;
          }
        } catch {
          // network error: try again on the next event
        }
      }),
    );
    if (changed) await this.ctx.storage.put('subs', subs);
    return sent;
  }

  private async putSchedule(request: Request): Promise<Response> {
    const body = (await request.json()) as { events?: unknown };
    const sentIds = (await this.ctx.storage.get<string[]>('sent')) ?? [];
    const events = normalizeSchedule(body.events, Date.now()).filter((e) => !sentIds.includes(e.id));
    await this.ctx.storage.put('schedule', events);
    const next = nextAlarmAt(events);
    if (next === null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(next);
    return json({ pending: events.length, next });
  }

  /** Durable Object alarm: send what is due, then wake up again for the next event. */
  async alarm() {
    const events = (await this.ctx.storage.get<AlertEvent[]>('schedule')) ?? [];
    const sentIds = (await this.ctx.storage.get<string[]>('sent')) ?? [];
    const { due, later } = takeDue(events, Date.now(), sentIds);
    for (const e of due) await this.notifyAll({ title: e.title, body: e.body, tag: e.tag });
    await this.ctx.storage.put({ schedule: later, sent: rememberSent(sentIds, due.map((e) => e.id)) });
    const next = nextAlarmAt(later);
    if (next !== null) await this.ctx.storage.setAlarm(next);
  }
}
