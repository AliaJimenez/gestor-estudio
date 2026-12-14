/** A shuffled copy (Fisher-Yates). */
export function shuffle<T>(xs: T[]): T[] {
  const r = xs.slice();
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}
