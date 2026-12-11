import { useEffect, useRef } from 'react';

/*
 * Optional live transcription with the Web Speech API (Chrome on Android supports it,
 * usually through Google's online service). It is only a convenience: the closure is
 * validated by recording length, never by the transcript.
 */

// Minimal types: the Web Speech API is not in TypeScript's standard DOM typings.
interface SpeechResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface SpeechEvent {
  resultIndex: number;
  results: ArrayLike<SpeechResult>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechEvent) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechCtor = new () => SpeechRecognitionLike;

function speechCtor(): SpeechCtor | undefined {
  if (typeof window === 'undefined') return undefined;
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export const speechSupported = (): boolean => speechCtor() !== undefined;

/** While `active`, listens and calls `onText` with every finished phrase. */
export function useSpeechTranscript(active: boolean, onText: (text: string) => void, lang = 'es-DO'): void {
  const onTextRef = useRef(onText);
  useEffect(() => {
    onTextRef.current = onText;
  }, [onText]);

  useEffect(() => {
    const Ctor = speechCtor();
    if (!active || !Ctor) return;
    let stopped = false;
    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal) onTextRef.current(result[0].transcript.trim());
      }
    };
    // Chrome stops after a silence; restart while we are still recording.
    recognition.onend = () => {
      if (!stopped) {
        try {
          recognition.start();
        } catch {
          // already started
        }
      }
    };
    recognition.onerror = () => undefined;
    try {
      recognition.start();
    } catch {
      return;
    }
    return () => {
      stopped = true;
      recognition.stop();
    };
  }, [active, lang]);
}
