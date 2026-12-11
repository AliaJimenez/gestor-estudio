import { deleteBlob, getBlob, listBlobIds, saveBlob, type BlobStore } from '../storage/idb';

/*
 * Full backup: every localStorage entry of the app plus every audio and image in IndexedDB,
 * in a single JSON file. Binary data is stored as base64.
 */

export const STORAGE_PREFIX = 'gestor-estudio:';
const BLOB_STORES: BlobStore[] = ['audio', 'images'];

export interface BackupBlob {
  store: BlobStore;
  id: string;
  type: string;
  /** base64 */
  data: string;
}

export interface Backup {
  app: 'gestor-estudio';
  version: 1;
  exportedAt: string;
  storage: Record<string, string>;
  blobs: BackupBlob[];
}

// --- base64 helpers (chunked so large audio files do not blow the call stack) ---

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(binary);
}

export function base64ToBytes(base64: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

async function blobToBytes(blob: Blob): Promise<Uint8Array> {
  if (typeof blob.arrayBuffer === 'function') return new Uint8Array(await blob.arrayBuffer());
  // Older engines (and some test environments): read through FileReader.
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

// --- Validation (pure) ---

/** Parses and checks a backup file. Returns an error message in Spanish when it is not valid. */
export function parseBackup(text: string): { backup: Backup } | { error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { error: 'El archivo no es un JSON válido.' };
  }
  if (typeof data !== 'object' || data === null) return { error: 'El archivo no es una copia de seguridad.' };
  const b = data as Partial<Backup>;
  if (b.app !== 'gestor-estudio') return { error: 'El archivo no es una copia de seguridad de Gestor de estudio.' };
  if (b.version !== 1) return { error: `Versión de copia no compatible: ${String(b.version)}.` };
  if (typeof b.storage !== 'object' || b.storage === null) return { error: 'La copia no tiene datos.' };
  for (const [key, value] of Object.entries(b.storage)) {
    if (!key.startsWith(STORAGE_PREFIX) || typeof value !== 'string') {
      return { error: `Dato inesperado en la copia: ${key}.` };
    }
  }
  const blobs = Array.isArray(b.blobs) ? b.blobs : [];
  for (const blob of blobs) {
    if (!BLOB_STORES.includes(blob.store) || typeof blob.id !== 'string' || typeof blob.data !== 'string') {
      return { error: 'La copia tiene un archivo de audio o imagen dañado.' };
    }
  }
  return {
    backup: {
      app: 'gestor-estudio',
      version: 1,
      exportedAt: String(b.exportedAt ?? ''),
      storage: b.storage,
      blobs,
    },
  };
}

/** Short summary shown before restoring. */
export function describeBackup(backup: Backup): string {
  const audio = backup.blobs.filter((b) => b.store === 'audio').length;
  const images = backup.blobs.filter((b) => b.store === 'images').length;
  const date = backup.exportedAt ? new Date(backup.exportedAt).toLocaleString('es-DO') : 'fecha desconocida';
  return `Copia del ${date}: ${Object.keys(backup.storage).length} grupos de datos, ${audio} audios y ${images} páginas a mano.`;
}

// --- Browser side ---

export async function createBackup(): Promise<Backup> {
  const storage: Record<string, string> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(STORAGE_PREFIX)) storage[key] = localStorage.getItem(key) ?? '';
  }
  const blobs: BackupBlob[] = [];
  for (const store of BLOB_STORES) {
    for (const id of await listBlobIds(store)) {
      const blob = await getBlob(store, id);
      if (!blob) continue;
      blobs.push({ store, id, type: blob.type, data: bytesToBase64(await blobToBytes(blob)) });
    }
  }
  return { app: 'gestor-estudio', version: 1, exportedAt: new Date().toISOString(), storage, blobs };
}

/** Replaces ALL app data with the backup. The caller reloads the page afterwards. */
export async function restoreBackup(backup: Backup): Promise<void> {
  const existing: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(STORAGE_PREFIX)) existing.push(key);
  }
  existing.forEach((key) => localStorage.removeItem(key));
  for (const [key, value] of Object.entries(backup.storage)) localStorage.setItem(key, value);

  for (const store of BLOB_STORES) {
    for (const id of await listBlobIds(store)) await deleteBlob(store, id);
  }
  for (const b of backup.blobs) {
    await saveBlob(b.store, b.id, new Blob([base64ToBytes(b.data)], { type: b.type }));
  }
}
