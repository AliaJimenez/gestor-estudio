import { useEffect, useState } from 'react';
import { getBlob } from '../storage/idb';

/** Plays a recording saved in IndexedDB. */
export function StoredAudio({ audioId, label }: { audioId: string; label: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    getBlob('audio', audioId)
      .then((blob) => {
        if (cancelled) return;
        if (!blob) {
          setMissing(true);
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setMissing(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [audioId]);

  if (missing) return <p className="text-sm text-muted">Audio no disponible en este dispositivo.</p>;
  if (!url) return <p className="text-sm text-muted">Cargando audio…</p>;
  return <audio controls src={url} aria-label={label} className="w-full" />;
}
