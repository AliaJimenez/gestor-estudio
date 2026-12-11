import type { Block, BlockType, Day } from '../data/types';

/** Display order of block types (rows of the weekly schedule). */
export const BLOCK_TYPES: readonly BlockType[] = ['teoria', 'practica', 'proyecto', 'repaso'];

export const BLOCK_TYPE_LABEL: Readonly<Record<BlockType, string>> = {
  teoria: 'Teoría',
  practica: 'Práctica',
  proyecto: 'Proyecto',
  repaso: 'Repaso',
};

/**
 * "Al terminar debo poder…" text. Built from the block's own title and description
 * with a fixed sentence per type, so no content is invented.
 */
export function expectedOutcome(block: Block): string {
  switch (block.type) {
    case 'teoria':
      return `Explicar de memoria, sin mirar notas, lo esencial de «${block.title}», y tener de 3 a 5 tarjetas creadas.`;
    case 'practica':
      return `Tener resuelto «${block.title}» escrito por mí, sin copiar y pegar, y los errores anotados.`;
    case 'proyecto':
      return `Tener en scraping-lab un cambio con su test y un commit pequeño: ${block.description}`;
    case 'repaso':
      return `Haber repasado las tarjetas del día y dejado listo: ${block.description}`;
  }
}

/**
 * Suggested minutes per resource: the day's theory time split evenly across its
 * resources, rounded to 5 minutes (never below 10). It is an estimate, not plan data.
 */
export function suggestedResourceMinutes(day: Day): number {
  if (day.resources.length === 0) return 0;
  const theory = day.blocks.filter((b) => b.type === 'teoria').reduce((s, b) => s + b.durationMin, 0);
  const base = theory > 0 ? theory : day.blocks[0]?.durationMin ?? 0;
  const perResource = Math.round(base / day.resources.length / 5) * 5;
  return Math.max(10, perResource);
}

/** "https://www.typescriptlang.org/docs/..." -> "typescriptlang.org" */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/** Why a block sits in another jornada, in lowercase for inline text. */
export function extraReasonLabel(reason: 'recuperacion' | 'capacidad' | 'refuerzo' | 'fusion'): string {
  if (reason === 'fusion') return 'fusionado';
  if (reason === 'refuerzo') return 'refuerzo';
  return 'recuperación';
}
