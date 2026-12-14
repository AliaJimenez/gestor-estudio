/*
 * Pure rules of a sync space (no Cloudflare APIs here, so they are easy to test).
 *
 * A "space" is the shared data of one person's devices. Its id is derived from a long
 * secret key: whoever knows the key can read and write the space, nobody else can find it.
 */

/** One synced piece of state: the JSON that a store saves in localStorage. */
export interface Doc {
  value: string;
  /** Server-assigned, increases with every write in the space. */
  rev: number;
  /** Client clock when the change was made (used for last-writer-wins after offline edits). */
  updatedAt: number;
  deviceId: string;
}

/** A notification the server must send at a given time. */
export interface AlertEvent {
  id: string;
  /** Epoch ms. */
  at: number;
  title: string;
  body: string;
  /** Notifications with the same tag replace each other on the device. */
  tag: string;
}

export const KEY_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;
/** Store names the app may sync (localStorage keys). */
export const DOC_KEY_PATTERN = /^gestor-estudio:[a-z-]{2,40}$/;
export const MAX_DOC_BYTES = 1_000_000;
export const MAX_EVENTS = 20;

export async function spaceIdFromKey(key: string): Promise<string> {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
  return [...hash].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Bearer token from the Authorization header, or ?key= (WebSockets cannot send headers). */
export function keyFromRequest(request: Request): string | null {
  const auth = request.headers.get('Authorization');
  const fromHeader = auth?.startsWith('Bearer ') ? auth.slice(7).trim() : null;
  const fromQuery = new URL(request.url).searchParams.get('key');
  const key = fromHeader ?? fromQuery;
  return key && KEY_PATTERN.test(key) ? key : null;
}

export function corsHeaders(origin: string | null, allowed: readonly string[]): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

/** Validates and cleans a schedule sent by a device: only future events, sorted, capped. */
export function normalizeSchedule(input: unknown, now: number): AlertEvent[] {
  if (!Array.isArray(input)) return [];
  const events: AlertEvent[] = [];
  for (const raw of input.slice(0, MAX_EVENTS)) {
    if (typeof raw !== 'object' || raw === null) continue;
    const e = raw as Partial<AlertEvent>;
    if (typeof e.id !== 'string' || typeof e.at !== 'number' || typeof e.title !== 'string') continue;
    if (e.at <= now) continue;
    events.push({
      id: e.id.slice(0, 120),
      at: e.at,
      title: e.title.slice(0, 120),
      body: typeof e.body === 'string' ? e.body.slice(0, 240) : '',
      tag: typeof e.tag === 'string' ? e.tag.slice(0, 60) : 'gestor-estudio',
    });
  }
  return events.sort((a, b) => a.at - b.at);
}

/** Splits the schedule at `now`: what must be sent, and what waits. Already-sent ids are dropped. */
export function takeDue(
  events: readonly AlertEvent[],
  now: number,
  alreadySent: readonly string[],
): { due: AlertEvent[]; later: AlertEvent[] } {
  // 1 s of tolerance: alarms can fire a few ms early.
  const due = events.filter((e) => e.at <= now + 1000 && !alreadySent.includes(e.id));
  const later = events.filter((e) => e.at > now + 1000);
  return { due, later };
}

export function nextAlarmAt(events: readonly AlertEvent[]): number | null {
  return events.length === 0 ? null : Math.min(...events.map((e) => e.at));
}

/** Keeps the most recent sent ids, so a re-sent schedule cannot notify twice. */
export function rememberSent(previous: readonly string[], ids: readonly string[], limit = 50): string[] {
  return [...previous, ...ids].slice(-limit);
}
