import '@fontsource/pixelify-sans/500.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';
import './story/story.css';
import { useCallback } from 'react';
import { useGameStore } from '../store/gameStore';
import { playStory, prepare } from './story/player';
import type { Story, Unit } from './types';

/** Opens a story full screen; `onFinished` runs only when it was watched to the end. */
export function useStoryPlayer() {
  return useCallback((unit: Unit, story: Story, endLabel: string, onFinished: () => void) => {
    const { capLang, muted, setMuted } = useGameStore.getState();
    playStory(prepare(unit, story, capLang, endLabel), {
      muted,
      onMute: setMuted,
      base: import.meta.env.BASE_URL,
      onDone: (finished) => {
        if (finished) onFinished();
      },
    });
  }, []);
}
