import { describe, expect, it } from 'vitest';
import { base64ToBytes, bytesToBase64, createBackup, describeBackup, parseBackup, restoreBackup } from './backup';

describe('backup', () => {
  it('round-trips bytes through base64, including large buffers', () => {
    const bytes = new Uint8Array(200_000).map((_, i) => i % 256);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
  });

  it('rejects files that are not a backup of this app', () => {
    expect(parseBackup('no es json')).toEqual({ error: 'El archivo no es un JSON válido.' });
    expect(parseBackup('{"app":"otra"}')).toMatchObject({ error: expect.stringContaining('no es una copia') });
    expect(parseBackup('{"app":"gestor-estudio","version":2,"storage":{}}')).toMatchObject({
      error: expect.stringContaining('Versión'),
    });
    expect(
      parseBackup('{"app":"gestor-estudio","version":1,"storage":{"otra-app:x":"1"}}'),
    ).toMatchObject({ error: expect.stringContaining('Dato inesperado') });
  });

  it('exports localStorage data and restores it, replacing what was there', async () => {
    localStorage.clear(); // the stores persist their default state on load
    localStorage.setItem('gestor-estudio:cards', '{"state":{"cards":[1]}}');
    localStorage.setItem('otra-app', 'no se toca');
    const backup = await createBackup();
    expect(Object.keys(backup.storage)).toEqual(['gestor-estudio:cards']);

    const text = JSON.stringify(backup);
    const parsed = parseBackup(text);
    if ('error' in parsed) throw new Error(parsed.error);
    expect(describeBackup(parsed.backup)).toContain('1 grupos de datos, 0 audios y 0 páginas a mano');

    localStorage.setItem('gestor-estudio:cards', '{"state":{"cards":[]}}');
    localStorage.setItem('gestor-estudio:extra', 'x');
    await restoreBackup(parsed.backup);
    expect(localStorage.getItem('gestor-estudio:cards')).toBe('{"state":{"cards":[1]}}');
    expect(localStorage.getItem('gestor-estudio:extra')).toBeNull();
    expect(localStorage.getItem('otra-app')).toBe('no se toca');
  });
});
