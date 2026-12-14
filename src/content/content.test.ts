import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PLAN } from '../data/plan';
import course from './course.json';

/*
 * Checks every animated story: valid scene templates with their required fields,
 * Spanish narration and English subtitles present, unique ids, and every unit linked
 * to a real jornada of the plan.
 */

interface Scene {
  k: string;
  t: string;
  say: string;
  en: string;
  [field: string]: unknown;
}
interface Story {
  id: string;
  title: string;
  scenes: Scene[];
}

const DIR = join(__dirname, 'stories');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json'));
const stories: (Story & { file: string })[] = files.flatMap((f) =>
  (JSON.parse(readFileSync(join(DIR, f), 'utf8')) as Story[]).map((s) => ({ ...s, file: f.replace('.json', '') })),
);

/** Fields each template needs (besides t, say and en). */
const REQUIRED: Record<string, string[]> = {
  hook: ['big'],
  chaos: ['items', 'sub'],
  boxes: ['boxes'],
  code: ['lines'],
  vs: ['a', 'b'],
  carton: ['tag', 'items', 'intruder'],
  flow: ['nodes'],
  steps: ['steps'],
  chat: ['msgs'],
  table: ['cols', 'rows'],
  recap: ['bullets'],
  // Series (invented stories with characters)
  set: ['place', 'cast'],
  cliff: ['big', 'sub'],
};

const SERIES_DIR = join(__dirname, 'series');
const episodes: (Story & { unit: string; episode: number })[] = readdirSync(SERIES_DIR)
  .filter((f) => f.endsWith('.json'))
  .flatMap((f) => JSON.parse(readFileSync(join(SERIES_DIR, f), 'utf8')));

describe('course content', () => {
  it('has 14 units, one per jornada of the plan, each with a story file', () => {
    expect(course.units).toHaveLength(14);
    expect(course.units.map((u) => u.dayId)).toEqual(PLAN.map((d) => d.id));
    for (const unit of course.units) expect(files).toContain(`${unit.file}.json`);
  });

  it('has 63 stories with unique ids', () => {
    expect(stories).toHaveLength(63);
    expect(new Set(stories.map((s) => s.id)).size).toBe(stories.length);
  });

  it('every scene uses a known template with its fields, Spanish narration and English subtitles', () => {
    for (const story of stories) {
      expect(story.title.length, story.id).toBeGreaterThan(3);
      expect(story.scenes.length, story.id).toBeGreaterThanOrEqual(4);
      expect(story.scenes.at(-1)?.k, `${story.id} ends with a recap`).toBe('recap');
      story.scenes.forEach((scene, i) => {
        const where = `${story.id} scene ${i + 1}`;
        expect(Object.keys(REQUIRED), where).toContain(scene.k);
        for (const field of ['t', 'say', 'en', ...REQUIRED[scene.k]]) expect(scene[field], `${where}: ${field}`).toBeTruthy();
        expect(scene.say.length, `${where} narration length`).toBeLessThan(420);
        expect(scene.en.length, `${where} subtitles`).toBeGreaterThan(20);
      });
    }
  });

  it('table rows match their columns and highlighted rows exist', () => {
    for (const story of stories) {
      for (const scene of story.scenes.filter((s) => s.k === 'table')) {
        const cols = scene.cols as string[];
        const rows = scene.rows as string[][];
        for (const row of rows) expect(row, story.id).toHaveLength(cols.length);
        for (const h of (scene.hl as number[] | undefined) ?? []) expect(h, story.id).toBeLessThan(rows.length);
      }
    }
  });

  it('a whole story narrates in about a minute (ElevenLabs credits stay predictable)', () => {
    for (const story of stories) {
      const chars = story.scenes.reduce((n, s) => n + s.say.length, 0);
      expect(chars, story.id).toBeLessThan(1600);
    }
  });
});

describe('series (invented stories)', () => {
  it('each episode belongs to a unit, is numbered in order and ends on a cliffhanger', () => {
    const units = course.units.map((u) => u.id);
    episodes.forEach((ep, i) => {
      expect(units, ep.id).toContain(ep.unit);
      expect(ep.episode, ep.id).toBe(i + 1);
      expect(ep.scenes.at(-1)?.k, ep.id).toBe('cliff');
    });
  });

  it('every scene uses a known template with Spanish narration and English subtitles', () => {
    const cast = ['lia', 'bit', 'ramon'];
    for (const ep of episodes) {
      ep.scenes.forEach((scene, i) => {
        const where = `${ep.id} scene ${i + 1}`;
        expect(Object.keys(REQUIRED), where).toContain(scene.k);
        for (const field of ['t', 'say', 'en', ...REQUIRED[scene.k]]) expect(scene[field], `${where}: ${field}`).toBeTruthy();
        if (scene.k === 'set') for (const [who] of scene.cast as [string, string][]) expect(cast, where).toContain(who);
      });
    }
  });
});
