import type { BlockType } from '../data/types';

/*
 * Tailwind only generates classes it can find literally in the source,
 * so the per-type classes are spelled out here instead of built with template strings.
 */
export const BLOCK_STYLES: Readonly<Record<BlockType, { soft: string; bar: string; text: string; dot: string }>> = {
  teoria: { soft: 'bg-teoria-soft', bar: 'border-teoria', text: 'text-teoria', dot: 'bg-teoria' },
  practica: { soft: 'bg-practica-soft', bar: 'border-practica', text: 'text-practica', dot: 'bg-practica' },
  proyecto: { soft: 'bg-proyecto-soft', bar: 'border-proyecto', text: 'text-proyecto', dot: 'bg-proyecto' },
  repaso: { soft: 'bg-repaso-soft', bar: 'border-repaso', text: 'text-repaso', dot: 'bg-repaso' },
};
