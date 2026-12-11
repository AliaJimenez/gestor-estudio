import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

/*
 * IndexedDB for binary data that is too big for localStorage:
 *   audio   voice recordings (mock interview answers, day closures)
 *   images  handwritten pages from the drawing canvas (milestone 7)
 * Each record is a Blob stored under a string id that the JSON state refers to.
 */

export type BlobStore = 'audio' | 'images';

interface StudyDb extends DBSchema {
  audio: { key: string; value: Blob };
  images: { key: string; value: Blob };
}

let dbPromise: Promise<IDBPDatabase<StudyDb>> | null = null;

function db(): Promise<IDBPDatabase<StudyDb>> {
  dbPromise ??= openDB<StudyDb>('gestor-estudio', 1, {
    upgrade(database) {
      database.createObjectStore('audio');
      database.createObjectStore('images');
    },
  });
  return dbPromise;
}

export async function saveBlob(store: BlobStore, id: string, blob: Blob): Promise<void> {
  await (await db()).put(store, blob, id);
}

export async function getBlob(store: BlobStore, id: string): Promise<Blob | undefined> {
  return (await db()).get(store, id);
}

export async function deleteBlob(store: BlobStore, id: string): Promise<void> {
  await (await db()).delete(store, id);
}

export async function listBlobIds(store: BlobStore): Promise<string[]> {
  return (await db()).getAllKeys(store);
}
