import { useEffect, useState } from 'react';
import { getBlob } from '../storage/idb';

/** Shows an image saved in IndexedDB (handwritten pages). */
export function StoredImage({ imageId, alt }: { imageId: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    let objectUrl: string | null = null;
    let cancelled = false;
    getBlob('images', imageId)
      .then((blob) => {
        if (cancelled) return;
        if (!blob) return setMissing(true);
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => !cancelled && setMissing(true));
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [imageId]);

  if (missing) return <p className="text-sm text-muted">Imagen no disponible en este dispositivo.</p>;
  if (!url) return <p className="text-sm text-muted">Cargando imagen…</p>;
  return <img src={url} alt={alt} className="w-full rounded-xl border border-line" />;
}
