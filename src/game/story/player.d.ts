import type { Story } from '../types';

export interface PreparedStory {
  id: string;
  title: string;
  badge: string;
  lang: 'es';
  capLang: 'es' | 'en';
  endLabel?: string;
  scenes: unknown[];
}

export const UI: Record<'yes' | 'no' | 'skip' | 'start' | 'done' | 'mute' | 'unmute' | 'paused', string>;

/** Story ready to play: Spanish narration, subtitles in Spanish or English. */
export function prepare(unit: { badge: string }, story: Story, capLang: 'es' | 'en', endLabel?: string): PreparedStory;

/** Plays a story full screen. onDone(true) when the last scene's button was pressed, false when closed early. */
export function playStory(
  story: PreparedStory,
  opts: { onDone: (finished: boolean) => void; muted: boolean; onMute?: (muted: boolean) => void; base?: string },
): void;
