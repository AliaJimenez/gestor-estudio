/*
 * Which documents to download and which to upload when a device (re)connects.
 * Pure function, so the rules are easy to read and to test.
 *
 * A "document" is one store's saved JSON (e.g. "gestor-estudio:cards").
 * Each device remembers, per document, the last server revision it saw (knownRevs)
 * and the time of local changes not uploaded yet (dirty).
 */

export interface ServerDoc {
  value: string;
  rev: number;
  updatedAt: number;
}

export type ConnectMode =
  /** Normal reconnect: merge both ways. */
  | 'merge'
  /** Joining a space: the space's data wins; local data only fills documents the space lacks. */
  | 'adopt-remote'
  /** Creating a space (or "upload this device"): local data wins everywhere. */
  | 'upload';

export interface ConnectInput {
  names: readonly string[];
  server: Readonly<Record<string, ServerDoc>>;
  /** Local saved JSON per document (null when the store never saved anything). */
  local: Readonly<Record<string, string | null>>;
  knownRevs: Readonly<Record<string, number>>;
  dirty: Readonly<Record<string, number>>;
  mode: ConnectMode;
}

export interface ConnectPlan {
  pull: string[];
  push: string[];
}

export function planConnect({ names, server, local, knownRevs, dirty, mode }: ConnectInput): ConnectPlan {
  const pull: string[] = [];
  const push: string[] = [];

  for (const name of names) {
    const remote = server[name];
    const mine = local[name];

    if (mode === 'upload') {
      if (mine !== null && mine !== undefined) push.push(name);
      continue;
    }
    if (!remote) {
      // The space does not have it yet: share what this device has.
      if (mine !== null && mine !== undefined) push.push(name);
      continue;
    }
    if (mode === 'adopt-remote') {
      pull.push(name);
      continue;
    }

    const known = knownRevs[name] ?? 0;
    const localChangeAt = dirty[name];
    const remoteChanged = remote.rev > known;

    if (localChangeAt === undefined) {
      if (remoteChanged) pull.push(name);
    } else if (!remoteChanged) {
      push.push(name);
    } else {
      // Both changed while apart: the most recent change wins (last writer wins).
      if (localChangeAt > remote.updatedAt) push.push(name);
      else pull.push(name);
    }
  }
  return { pull, push };
}
