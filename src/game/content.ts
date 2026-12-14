import course from '../content/course.json';
import type { UnitContent } from './progress';
import type { Episode, Story, Unit, UnitLessons } from './types';

/* All course content, bundled with the app so it works offline. */

const storyFiles = import.meta.glob<Story[]>('../content/stories/*.json', { eager: true, import: 'default' });
const lessonFiles = import.meta.glob<UnitLessons>('../content/lessons/*.json', { eager: true, import: 'default' });
const seriesFiles = import.meta.glob<Episode[]>('../content/series/*.json', { eager: true, import: 'default' });

const byFile = <T>(files: Record<string, T>, name: string): T | undefined =>
  Object.entries(files).find(([path]) => path.endsWith(`/${name}.json`))?.[1];

export const UNITS: Unit[] = course.units;
export const EPISODES: Episode[] = Object.values(seriesFiles).flat().sort((a, b) => a.episode - b.episode);

export const CONTENT: UnitContent[] = UNITS.map((unit) => {
  const lessons = byFile(lessonFiles, unit.file);
  if (!lessons) throw new Error(`Missing lessons for ${unit.id}`);
  return {
    unit,
    stories: byFile(storyFiles, unit.file) ?? [],
    lessons,
    episode: EPISODES.find((e) => e.unit === unit.id),
  };
});

export const contentOf = (unitId: string) => CONTENT.find((c) => c.unit.id === unitId);

/** Number of the unit (1-based) for labels like "Unidad 3". */
export const unitNumber = (unitId: string) => UNITS.findIndex((u) => u.id === unitId) + 1;
