import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/*
 * This device's sync settings. Deliberately stored under a different prefix
 * ("gestor-estudio-device:") so it is never synced to other devices nor included in backups.
 */

export type SyncStatus = 'apagado' | 'conectando' | 'conectado' | 'sin-conexion' | 'error';

interface SyncConfigState {
  /** Secret key of the space. Undefined = this device is not linked. */
  key?: string;
  deviceId: string;
  /** Last server revision seen per document. */
  knownRevs: Record<string, number>;
  /** Local changes not uploaded yet: document -> time of the change. */
  dirty: Record<string, number>;
  /** This device receives push notifications from the server. */
  pushEnabled: boolean;
  status: SyncStatus;
  lastSyncAt?: number;
  error?: string;
}

const randomId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `dev-${Date.now()}-${Math.random()}`;

export const useSyncConfig = create<SyncConfigState>()(
  persist(
    (): SyncConfigState => ({
      deviceId: randomId(),
      knownRevs: {},
      dirty: {},
      pushEnabled: false,
      status: 'apagado',
    }),
    {
      name: 'gestor-estudio-device:sync',
      version: 1,
      // The connection status is live information, not something to restore.
      partialize: ({ key, deviceId, knownRevs, dirty, pushEnabled, lastSyncAt }) => ({
        key,
        deviceId,
        knownRevs,
        dirty,
        pushEnabled,
        lastSyncAt,
      }),
    },
  ),
);

/** 32 random bytes in base64url: the space key (also its only password). */
export function generateSpaceKey(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const KEY_PATTERN = /^[A-Za-z0-9_-]{32,64}$/;

/**
 * Server address, set at build time (.env.development / .env.production). Empty = sync not available.
 * An object (not a constant) so tests can point it to a fake server.
 */
export const syncServer = {
  url: ((import.meta.env.VITE_SYNC_URL as string | undefined) ?? '').replace(/\/$/, ''),
};

/** Link that opens the app and links the device that scans it. */
export function linkUrl(key: string): string {
  return `${window.location.origin}${window.location.pathname}#/vincular?k=${key}`;
}
