import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Icon } from '../components/Icon';
import { btn, card, input } from '../components/ui';
import { syncEngine } from '../sync/engine';
import { disablePush, enablePush, pushSupported, sendTestPush } from '../sync/push';
import { generateSpaceKey, KEY_PATTERN, linkUrl, syncServer, useSyncConfig, type SyncStatus } from '../sync/syncConfig';

const STATUS_TEXT: Record<SyncStatus, string> = {
  apagado: 'No vinculado',
  conectando: 'Conectando…',
  conectado: 'Sincronizado',
  'sin-conexion': 'Sin conexión (se sincroniza al volver)',
  error: 'No se pudo conectar',
};

/** Pairing, live status and push notifications for this device. */
export function SyncScreen() {
  const config = useSyncConfig();
  return (
    <section className="mx-auto max-w-2xl">
      <Link to="/mas" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent">
        <Icon name="back" className="h-5 w-5" />
        Más
      </Link>
      <h1 className="mt-1 text-2xl font-bold">Sincronizar dispositivos</h1>
      <p className="mt-2 text-muted">
        Usa la app en la laptop y en el teléfono con los mismos datos. El Pomodoro y el bloque en curso se ven en los dos, y
        ambos reciben los avisos.
      </p>
      {!syncServer.url ? (
        <p className={`${card} mt-4`}>La sincronización no está configurada en esta versión de la app.</p>
      ) : config.key ? (
        <Linked />
      ) : (
        <NotLinked />
      )}
    </section>
  );
}

function NotLinked() {
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const [pasted, setPasted] = useState('');
  const pastedKey = extractKey(pasted);

  return (
    <div className="mt-4 space-y-4">
      <div className={card}>
        <h2 className="text-lg font-bold">Empezar en este dispositivo</h2>
        <p className="mt-1 text-sm text-muted">
          Hazlo en el dispositivo que ya tiene tus datos (por ejemplo, la laptop). Sus datos se suben al espacio.
        </p>
        <button
          type="button"
          className={`${btn.primary} mt-3 w-full`}
          disabled={creating}
          onClick={async () => {
            setCreating(true);
            await syncEngine.createSpace(generateSpaceKey());
            setCreating(false);
          }}
        >
          {creating ? 'Creando…' : 'Crear espacio con este dispositivo'}
        </button>
      </div>

      <div className={card}>
        <h2 className="text-lg font-bold">Ya tengo un enlace</h2>
        <p className="mt-1 text-sm text-muted">
          Escanea el código QR del otro dispositivo con la cámara, o pega aquí el enlace.
        </p>
        <label htmlFor="pasted-link" className="sr-only">
          Enlace de vinculación
        </label>
        <input
          id="pasted-link"
          className={`${input} mt-3 w-full`}
          placeholder="https://…/#/vincular?k=…"
          value={pasted}
          onChange={(e) => setPasted(e.target.value)}
        />
        <button
          type="button"
          className={`${btn.secondary} mt-2`}
          disabled={!pastedKey}
          onClick={() => navigate(`/vincular?k=${pastedKey}`)}
        >
          Continuar
        </button>
      </div>
    </div>
  );
}

function extractKey(text: string): string | null {
  const trimmed = text.trim();
  const fromLink = /[?&]k=([A-Za-z0-9_-]+)/.exec(trimmed)?.[1];
  const key = fromLink ?? trimmed;
  return KEY_PATTERN.test(key) ? key : null;
}

/** Asks the server every 15 s how many devices are online and subscribed to push. */
function useLinkedDevices(active: boolean): { online: number; push: number } | null {
  const [devices, setDevices] = useState<{ online: number; push: number } | null>(null);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const load = () =>
      syncEngine
        .request('GET', '/v1/devices')
        .then((r) => r.json())
        .then((d: { online: number; push: number }) => !cancelled && setDevices(d))
        .catch(() => undefined);
    void load();
    const id = window.setInterval(load, 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [active]);
  return active ? devices : null;
}

function Linked() {
  const config = useSyncConfig();
  const link = linkUrl(config.key!);
  const [qr, setQr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pushMessage, setPushMessage] = useState('');
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  const [showQr, setShowQr] = useState(false);

  useEffect(() => {
    if (!showQr) return;
    let cancelled = false;
    QRCode.toDataURL(link, { margin: 1, width: 260, color: { dark: '#1a2433', light: '#ffffff' } })
      .then((url) => !cancelled && setQr(url))
      .catch(() => setQr(null));
    return () => {
      cancelled = true;
    };
  }, [link, showQr]);

  const dirtyCount = Object.keys(config.dirty).length;
  const devices = useLinkedDevices(config.status === 'conectado');

  return (
    <div className="mt-4 space-y-4">
      <div className={card} role="status">
        <p className="flex items-center gap-2 font-bold">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              config.status === 'conectado' ? 'bg-practica' : config.status === 'conectando' ? 'bg-repaso' : 'bg-proyecto'
            }`}
            aria-hidden
          />
          {STATUS_TEXT[config.status]}
        </p>
        <p className="mt-1 text-sm text-muted">
          {config.lastSyncAt
            ? `Último cambio sincronizado: ${new Date(config.lastSyncAt).toLocaleString('es-DO', { timeStyle: 'short', dateStyle: 'short' })}`
            : 'Aún no se ha sincronizado nada.'}
          {dirtyCount > 0 && ` · ${dirtyCount} cambio${dirtyCount === 1 ? '' : 's'} por subir`}
        </p>
        {devices && (
          <p className="mt-2 text-sm">
            <strong className="tabular">{devices.online}</strong> {devices.online === 1 ? 'dispositivo conectado' : 'dispositivos conectados'} ahora ·{' '}
            <strong className="tabular">{devices.push}</strong> con avisos activados
          </p>
        )}
        {config.status !== 'conectado' && (
          <button type="button" className={`${btn.small} mt-3`} onClick={() => void syncEngine.connect('merge')}>
            Reintentar ahora
          </button>
        )}
      </div>

      <div className={card}>
        <h2 className="text-lg font-bold">Vincular otro dispositivo</h2>
        <p className="mt-1 text-sm text-muted">
          Abre la cámara del otro dispositivo y escanea el código, o envíate el enlace. Quien tenga este enlace puede ver y cambiar
          tus datos: no lo compartas.
        </p>
        {!showQr ? (
          <button type="button" className={`${btn.secondary} mt-3`} onClick={() => setShowQr(true)}>
            Mostrar código QR y enlace
          </button>
        ) : (
          <>
            {qr && <img src={qr} alt="Código QR para vincular otro dispositivo" className="mx-auto mt-3 h-64 w-64 rounded-xl" />}
            <p className="mt-3 break-all rounded-lg bg-surface-2 p-3 text-xs select-all">{link}</p>
            <button
              type="button"
              className={`${btn.small} mt-2`}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  setCopied(true);
                } catch {
                  setCopied(false);
                }
              }}
            >
              {copied ? 'Enlace copiado' : 'Copiar enlace'}
            </button>
          </>
        )}
      </div>

      <div className={card}>
        <h2 className="text-lg font-bold">Avisos en este dispositivo</h2>
        <p className="mt-1 text-sm text-muted">
          Cuando termina un enfoque, un descanso o el tiempo de un bloque, el servidor avisa a todos los dispositivos que lo
          tengan activado, aunque la app esté cerrada o la pantalla bloqueada.
        </p>
        {!pushSupported() ? (
          <p className="mt-3 text-sm font-bold">
            Este navegador no admite avisos desde el servidor. En Android, instala la app desde Chrome.
          </p>
        ) : (
          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3">
            <input
              type="checkbox"
              role="switch"
              className="h-6 w-6 accent-[var(--accent)]"
              checked={config.pushEnabled}
              onChange={async (e) => {
                if (e.target.checked) {
                  const result = await enablePush();
                  setPushMessage(
                    result === 'activado'
                      ? 'Avisos activados en este dispositivo.'
                      : result === 'permiso-denegado'
                        ? 'Chrome bloqueó las notificaciones. Actívalas en la configuración del sitio.'
                        : 'No se pudieron activar los avisos. Revisa la conexión e inténtalo de nuevo.',
                  );
                } else {
                  await disablePush();
                  setPushMessage('Avisos desactivados en este dispositivo.');
                }
              }}
            />
            <span className="font-bold">Recibir avisos en este dispositivo</span>
          </label>
        )}
        <button
          type="button"
          className={`${btn.secondary} mt-3`}
          onClick={async () => {
            try {
              const sent = await sendTestPush();
              setPushMessage(
                sent === 0
                  ? 'Ningún dispositivo tiene los avisos activados todavía.'
                  : `Aviso de prueba enviado a ${sent} dispositivo${sent === 1 ? '' : 's'}.`,
              );
            } catch {
              setPushMessage('No se pudo enviar la prueba. Revisa la conexión.');
            }
          }}
        >
          Enviar aviso de prueba a todos
        </button>
        <p className="mt-2 text-sm" aria-live="polite">
          {pushMessage}
        </p>
      </div>

      <div className={card}>
        <h2 className="text-lg font-bold">Desvincular</h2>
        <p className="mt-1 text-sm text-muted">
          Este dispositivo deja de sincronizar. Sus datos se quedan aquí; el otro dispositivo sigue igual.
        </p>
        {confirmUnlink ? (
          <div className="mt-3 flex gap-2">
            <button type="button" className={`${btn.small} text-proyecto`} onClick={() => void syncEngine.unlink()}>
              Sí, desvincular
            </button>
            <button type="button" className={btn.small} onClick={() => setConfirmUnlink(false)}>
              Cancelar
            </button>
          </div>
        ) : (
          <button type="button" className={`${btn.small} mt-3`} onClick={() => setConfirmUnlink(true)}>
            Desvincular este dispositivo
          </button>
        )}
      </div>
    </div>
  );
}
