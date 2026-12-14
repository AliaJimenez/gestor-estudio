import { describe, expect, it } from 'vitest';
import { corsHeaders, keyFromRequest, nextAlarmAt, normalizeSchedule, rememberSent, spaceIdFromKey, takeDue } from './space';

const KEY = 'a'.repeat(43);

describe('space key', () => {
  it('reads the key from the header or the query string, and rejects bad ones', () => {
    expect(keyFromRequest(new Request('https://x/v1/state', { headers: { Authorization: `Bearer ${KEY}` } }))).toBe(KEY);
    expect(keyFromRequest(new Request(`https://x/v1/ws?key=${KEY}`))).toBe(KEY);
    expect(keyFromRequest(new Request('https://x/v1/state', { headers: { Authorization: 'Bearer corta' } }))).toBeNull();
    expect(keyFromRequest(new Request('https://x/v1/state'))).toBeNull();
  });

  it('derives a stable, opaque space id', async () => {
    const id = await spaceIdFromKey(KEY);
    expect(id).toMatch(/^[0-9a-f]{64}$/);
    expect(await spaceIdFromKey(KEY)).toBe(id);
    expect(await spaceIdFromKey('b'.repeat(43))).not.toBe(id);
  });

  it('allows only the configured origins', () => {
    const allowed = ['https://aliajimenez.github.io'];
    expect(corsHeaders('https://aliajimenez.github.io', allowed)['Access-Control-Allow-Origin']).toBe('https://aliajimenez.github.io');
    expect(corsHeaders('https://evil.example', allowed)['Access-Control-Allow-Origin']).toBeUndefined();
  });
});

describe('notification schedule', () => {
  const now = 1_000_000;
  const ev = (id: string, at: number) => ({ id, at, title: id, body: '', tag: 't' });

  it('keeps only valid future events, sorted', () => {
    const events = normalizeSchedule([ev('b', now + 2000), ev('past', now - 1), { id: 1 }, ev('a', now + 1000)], now);
    expect(events.map((e) => e.id)).toEqual(['a', 'b']);
    expect(normalizeSchedule('nope', now)).toEqual([]);
  });

  it('splits due events from later ones and never resends an id', () => {
    const events = [ev('a', now + 500), ev('b', now + 60_000)];
    expect(takeDue(events, now, [])).toEqual({ due: [events[0]], later: [events[1]] });
    expect(takeDue(events, now, ['a']).due).toEqual([]);
    expect(nextAlarmAt([events[1]])).toBe(now + 60_000);
    expect(nextAlarmAt([])).toBeNull();
  });

  it('remembers a bounded number of sent ids', () => {
    expect(rememberSent(['x', 'y'], ['z'], 2)).toEqual(['y', 'z']);
  });
});
