import { useCallback, useEffect, useRef, useState } from 'react';

/*
 * Voice recording with MediaRecorder: start, pause, resume, stop, reset.
 * The duration is computed from timestamps (pauses excluded), like the other timers.
 * Reused by the mock interview and by the day closure.
 */

export type RecorderState = 'idle' | 'requesting' | 'recording' | 'paused' | 'stopped' | 'error';

export interface Recorder {
  state: RecorderState;
  /** Recorded time so far, without pauses. */
  elapsedMs: number;
  blob: Blob | null;
  /** Object URL of the finished recording, for an <audio> element. */
  url: string | null;
  error: string | null;
  supported: boolean;
  start: () => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  reset: () => void;
}

/** Picks a format the browser can record. Chrome on Android: WebM/Opus. */
function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return undefined;
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find((t) =>
    MediaRecorder.isTypeSupported(t),
  );
}

export function useRecorder(): Recorder {
  const supported = typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  const [state, setState] = useState<RecorderState>('idle');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Duration bookkeeping: time accumulated in finished segments + start of the current one.
  const [accumulatedMs, setAccumulatedMs] = useState(0);
  const [segmentStart, setSegmentStart] = useState<number | null>(null);
  const [now, setNow] = useState(0);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const elapsedMs = accumulatedMs + (segmentStart !== null ? Math.max(0, now - segmentStart) : 0);

  // Refresh the clock a few times per second while recording so the counter moves.
  useEffect(() => {
    if (state !== 'recording') return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [state]);

  const releaseStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  /** Ends the current recording segment and adds its length to the total. */
  const closeSegment = (start: number | null) => {
    if (start === null) return;
    const at = Date.now();
    setAccumulatedMs((ms) => ms + (at - start));
    setSegmentStart(null);
    setNow(at);
  };

  // Free the microphone and the object URL when the component goes away.
  useEffect(
    () => () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') recorderRef.current.stop();
      releaseStream();
    },
    [],
  );
  useEffect(() => () => {
    if (url) URL.revokeObjectURL(url);
  }, [url]);

  const start = useCallback(async () => {
    if (!supported) {
      setError('Este navegador no permite grabar audio.');
      setState('error');
      return;
    }
    setError(null);
    setState('requesting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        const result = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || 'audio/webm' });
        setBlob(result);
        setUrl(URL.createObjectURL(result));
        setState('stopped');
        releaseStream();
      };
      recorderRef.current = recorder;
      const startedAt = Date.now();
      setAccumulatedMs(0);
      setSegmentStart(startedAt);
      setNow(startedAt);
      recorder.start(1000); // a chunk every second, so little is lost if the tab dies
      setState('recording');
    } catch {
      setError('No pude usar el micrófono. Revisa el permiso del navegador.');
      setState('error');
      releaseStream();
    }
  }, [supported]);

  const pause = useCallback(() => {
    if (recorderRef.current?.state !== 'recording') return;
    recorderRef.current.pause();
    closeSegment(segmentStart);
    setState('paused');
  }, [segmentStart]);

  const resume = useCallback(() => {
    if (recorderRef.current?.state !== 'paused') return;
    recorderRef.current.resume();
    const at = Date.now();
    setSegmentStart(at);
    setNow(at);
    setState('recording');
  }, []);

  const stop = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;
    closeSegment(segmentStart);
    recorder.stop(); // onstop builds the blob
  }, [segmentStart]);

  const reset = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    releaseStream();
    recorderRef.current = null;
    chunksRef.current = [];
    setAccumulatedMs(0);
    setSegmentStart(null);
    setBlob(null);
    setUrl(null);
    setError(null);
    setState('idle');
  }, []);

  return { state, elapsedMs, blob, url, error, supported, start, pause, resume, stop, reset };
}
