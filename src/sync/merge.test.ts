import { describe, expect, it } from 'vitest';
import { planConnect, type ConnectInput } from './merge';

const base: ConnectInput = {
  names: ['a', 'b'],
  server: {},
  local: { a: '{"a":1}', b: null },
  knownRevs: {},
  dirty: {},
  mode: 'merge',
};

describe('planConnect', () => {
  it('creating a space uploads everything the device has', () => {
    expect(planConnect({ ...base, mode: 'upload', server: { a: { value: 'x', rev: 9, updatedAt: 9 } } })).toEqual({
      pull: [],
      push: ['a'],
    });
  });

  it('joining a space takes the space data, and shares only what the space lacks', () => {
    const plan = planConnect({
      ...base,
      mode: 'adopt-remote',
      local: { a: '{"phone":1}', b: '{"phone":2}' },
      server: { a: { value: '{"pc":1}', rev: 3, updatedAt: 3 } },
    });
    expect(plan).toEqual({ pull: ['a'], push: ['b'] });
  });

  it('downloads documents changed by another device', () => {
    const plan = planConnect({ ...base, server: { a: { value: 'x', rev: 5, updatedAt: 5 } }, knownRevs: { a: 4 } });
    expect(plan).toEqual({ pull: ['a'], push: [] });
  });

  it('uploads local changes made offline when nobody else changed the document', () => {
    const plan = planConnect({ ...base, server: { a: { value: 'x', rev: 4, updatedAt: 4 } }, knownRevs: { a: 4 }, dirty: { a: 100 } });
    expect(plan).toEqual({ pull: [], push: ['a'] });
  });

  it('when both changed, the most recent change wins', () => {
    const server = { a: { value: 'x', rev: 6, updatedAt: 200 } };
    expect(planConnect({ ...base, server, knownRevs: { a: 4 }, dirty: { a: 300 } })).toEqual({ pull: [], push: ['a'] });
    expect(planConnect({ ...base, server, knownRevs: { a: 4 }, dirty: { a: 100 } })).toEqual({ pull: ['a'], push: [] });
  });

  it('does nothing when everything is up to date', () => {
    expect(planConnect({ ...base, server: { a: { value: 'x', rev: 4, updatedAt: 4 } }, knownRevs: { a: 4 } })).toEqual({
      pull: [],
      push: [],
    });
  });
});
