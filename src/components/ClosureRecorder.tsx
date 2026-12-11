import { useCallback, useState } from 'react';
import { MIN_AUDIO_SECONDS, type Recording } from '../domain/closure';
import { formatSeconds } from '../domain/mock';
import { useRecorder } from '../hooks/useRecorder';
import { speechSupported, useSpeechTranscript } from '../hooks/useSpeechTranscript';
import { deleteBlob, saveBlob } from '../storage/idb';
import { StoredAudio } from './StoredAudio';
import { btn } from './ui';

interface ClosureRecorderProps {
  dayId: string;
  recordings: Recording[];
  transcript: string;
  onRecordingsChange: (recordings: Recording[]) => void;
  onTranscriptChange: (text: string) => void;
}

/** "Hablar": record, pause, listen, re-record; saved recordings add up towards 90 seconds. */
export function ClosureRecorder({ dayId, recordings, transcript, onRecordingsChange, onTranscriptChange }: ClosureRecorderProps) {
  const recorder = useRecorder();
  const [transcribe, setTranscribe] = useState(false);
  const [saving, setSaving] = useState(false);
  const savedSeconds = recordings.reduce((s, r) => s + r.durationSec, 0);
  const currentSeconds = Math.floor(recorder.elapsedMs / 1000);
  const recording = recorder.state === 'recording' || recorder.state === 'paused';

  const appendTranscript = useCallback(
    (text: string) => onTranscriptChange(transcript ? `${transcript} ${text}` : text),
    [transcript, onTranscriptChange],
  );
  useSpeechTranscript(transcribe && recorder.state === 'recording', appendTranscript);

  const keep = async () => {
    if (!recorder.blob) return;
    setSaving(true);
    const id = `${dayId}-a${Date.now()}`;
    try {
      await saveBlob('audio', id, recorder.blob);
      onRecordingsChange([...recordings, { id, durationSec: currentSeconds }]);
      recorder.reset();
    } finally {
      setSaving(false);
    }
  };

  const remove = (id: string) => {
    onRecordingsChange(recordings.filter((r) => r.id !== id));
    void deleteBlob('audio', id).catch(() => undefined);
  };

  return (
    <div>
      <p className="font-bold tabular" aria-live="polite">
        Grabado: {formatSeconds(savedSeconds + (recording ? currentSeconds : 0))} de {formatSeconds(MIN_AUDIO_SECONDS)} mínimo
      </p>

      {speechSupported() && (
        <label className="mt-2 flex min-h-11 items-center gap-3">
          <input
            type="checkbox"
            className="h-6 w-6 accent-[var(--accent)]"
            checked={transcribe}
            onChange={(e) => setTranscribe(e.target.checked)}
          />
          <span>Transcribir mientras grabo (opcional; no cuenta para validar)</span>
        </label>
      )}

      {recorder.error && (
        <p role="alert" className="mt-2 font-bold text-proyecto">
          {recorder.error}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {(recorder.state === 'idle' || recorder.state === 'error') && (
          <button type="button" className={btn.primary} onClick={() => void recorder.start()}>
            Grabar
          </button>
        )}
        {recorder.state === 'requesting' && <p className="text-muted">Pidiendo el micrófono…</p>}
        {recording && (
          <>
            {recorder.state === 'paused' ? (
              <button type="button" className={btn.secondary} onClick={recorder.resume}>
                Reanudar
              </button>
            ) : (
              <button type="button" className={btn.secondary} onClick={recorder.pause}>
                Pausar
              </button>
            )}
            <button type="button" className={btn.primary} onClick={recorder.stop}>
              Terminar
            </button>
          </>
        )}
      </div>

      {recorder.state === 'stopped' && recorder.url && (
        <div className="mt-3 rounded-xl bg-surface-2 p-3">
          <p className="text-sm text-muted">Escucha antes de guardar ({formatSeconds(currentSeconds)}).</p>
          <audio controls src={recorder.url} className="mt-2 w-full" aria-label="Escuchar la grabación nueva" />
          <div className="mt-2 flex gap-2">
            <button type="button" className={btn.secondary} onClick={() => void keep()} disabled={saving}>
              Guardar grabación
            </button>
            <button type="button" className={btn.secondary} onClick={recorder.reset}>
              Regrabar
            </button>
          </div>
        </div>
      )}

      {recordings.length > 0 && (
        <ul className="mt-4 space-y-3">
          {recordings.map((r, i) => (
            <li key={r.id}>
              <p className="text-sm font-bold">
                Grabación {i + 1} · {formatSeconds(r.durationSec)}
              </p>
              <StoredAudio audioId={r.id} label={`Grabación ${i + 1}`} />
              <button type="button" className={`${btn.small} mt-1`} onClick={() => remove(r.id)}>
                Borrar grabación
              </button>
            </li>
          ))}
        </ul>
      )}

      {transcript && (
        <div className="mt-4">
          <label htmlFor="closure-transcript" className="text-sm font-bold">
            Transcripción (editable)
          </label>
          <textarea
            id="closure-transcript"
            rows={4}
            className="mt-1 w-full rounded-xl border border-line bg-surface p-3"
            value={transcript}
            onChange={(e) => onTranscriptChange(e.target.value)}
          />
        </div>
      )}
    </div>
  );
}
