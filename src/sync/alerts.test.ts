import { describe, expect, it } from 'vitest';
import { toInstant } from '../domain/time';
import { computeAlerts } from './alerts';

const at = (date: string, h: number, m = 0) => toInstant(date, h * 60 + m).getTime();
const base = { today: '2026-12-14', goal: 30 };

describe('computeAlerts', () => {
  it('reminds in the evening while the daily goal is not met', () => {
    const events = computeAlerts({ ...base, nowMs: at('2026-12-14', 12), xpToday: 10 });
    expect(events.map((e) => [e.title, e.at])).toEqual([
      ['Te faltan 20 XP para tu meta', at('2026-12-14', 19)],
      ['Última llamada de hoy', at('2026-12-14', 21, 30)],
    ]);
  });

  it('says nothing once the goal is met, except tomorrow’s unit', () => {
    const events = computeAlerts({ ...base, nowMs: at('2026-12-14', 12), xpToday: 30, unitTomorrow: 'React' });
    expect(events.map((e) => [e.title, e.at])).toEqual([['Hoy toca: React', at('2026-12-15', 9)]]);
  });

  it('announces today’s unit in the morning only before playing, and skips past times', () => {
    expect(computeAlerts({ ...base, nowMs: at('2026-12-14', 7), xpToday: 0, unitToday: 'Hooks' })[0].title).toBe('Hoy toca: Hooks');
    expect(computeAlerts({ ...base, nowMs: at('2026-12-14', 7), xpToday: 5, unitToday: 'Hooks' }).some((e) => e.id.startsWith('morning'))).toBe(false);
    expect(computeAlerts({ ...base, nowMs: at('2026-12-14', 22), xpToday: 0, unitToday: 'Hooks' })).toEqual([]);
  });

  it('a new XP total gives new ids, so the server replaces the old reminders', () => {
    const a = computeAlerts({ ...base, nowMs: at('2026-12-14', 12), xpToday: 5 });
    const b = computeAlerts({ ...base, nowMs: at('2026-12-14', 12), xpToday: 15 });
    expect(a[0].id).not.toBe(b[0].id);
  });
});
