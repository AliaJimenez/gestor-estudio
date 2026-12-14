import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { btn, card } from '../components/ui';
import { syncEngine } from '../sync/engine';
import { KEY_PATTERN, syncServer, useSyncConfig } from '../sync/syncConfig';

/** Opened from the QR code / link: links this device to the space. */
export function LinkScreen() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const key = params.get('k') ?? '';
  const currentKey = useSyncConfig((s) => s.key);
  const status = useSyncConfig((s) => s.status);
  const [busy, setBusy] = useState(false);
  const [confirmUpload, setConfirmUpload] = useState(false);

  if (!syncServer.url) {
    return <p className={card}>La sincronización no está configurada en esta versión de la app.</p>;
  }
  if (!KEY_PATTERN.test(key)) {
    return (
      <section className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold">Enlace no válido</h1>
        <p className="mt-2 text-muted">Vuelve a escanear el código QR o copia el enlace completo.</p>
        <Link to="/sincronizar" className={`${btn.secondary} mt-4`}>
          Ir a Sincronizar
        </Link>
      </section>
    );
  }
  if (currentKey === key) {
    return (
      <section className="mx-auto max-w-2xl">
        <h1 className="text-2xl font-bold">Este dispositivo ya está vinculado</h1>
        <Link to="/sincronizar" className={`${btn.secondary} mt-4`}>
          Ver la sincronización
        </Link>
      </section>
    );
  }

  const join = async (mode: 'adopt-remote' | 'upload') => {
    setBusy(true);
    if (currentKey) await syncEngine.unlink();
    await syncEngine.join(key, mode);
    setBusy(false);
    if (useSyncConfig.getState().status === 'conectado') navigate('/sincronizar');
  };

  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Vincular este dispositivo</h1>
      <p className="mt-2">
        Este dispositivo va a usar los mismos datos que el otro: jornadas, bloques, Pomodoro, tarjetas, cierres y ajustes.
      </p>
      {currentKey && (
        <p className="mt-2 text-sm font-bold text-proyecto">Ya estaba vinculado a otro espacio; se cambiará a este.</p>
      )}

      <div className={`${card} mt-4`}>
        <button type="button" className={`${btn.primary} w-full`} disabled={busy} onClick={() => void join('adopt-remote')}>
          {busy ? 'Vinculando…' : 'Vincular y usar los datos del otro dispositivo'}
        </button>
        <p className="mt-2 text-sm text-muted">Recomendado. Lo que haya en este dispositivo se reemplaza por los datos compartidos.</p>
      </div>

      <div className={`${card} mt-3`}>
        {confirmUpload ? (
          <>
            <p className="font-bold">¿Seguro? Los datos del otro dispositivo se reemplazan por los de este.</p>
            <div className="mt-2 flex gap-2">
              <button type="button" className={`${btn.small} text-proyecto`} disabled={busy} onClick={() => void join('upload')}>
                Sí, subir los de este dispositivo
              </button>
              <button type="button" className={btn.small} onClick={() => setConfirmUpload(false)}>
                Cancelar
              </button>
            </div>
          </>
        ) : (
          <button type="button" className={btn.link} onClick={() => setConfirmUpload(true)}>
            Prefiero subir los datos de este dispositivo
          </button>
        )}
      </div>

      {status === 'error' && (
        <p role="alert" className="mt-3 font-bold text-proyecto">
          No se pudo conectar con el servidor. Revisa la conexión e inténtalo de nuevo.
        </p>
      )}
    </section>
  );
}
