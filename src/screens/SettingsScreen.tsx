import { useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Icon } from '../components/Icon';
import { PomodoroRhythm } from '../components/PomodoroRhythm';
import { btn, card, input } from '../components/ui';
import { formatClock, formatDateShort, parseClock } from '../domain/time';
import { ensureNotificationPermission, phaseAlert, unlockAudio } from '../lib/alerts';
import { createBackup, describeBackup, parseBackup, restoreBackup, type Backup } from '../lib/backup';
import { downloadText } from '../lib/download';
import { useCalendarStore } from '../store/calendarStore';
import { useSettingsStore, type Theme } from '../store/settingsStore';
import { syncEngine } from '../sync/engine';

const THEMES: { id: Theme; label: string }[] = [
  { id: 'sistema', label: 'Como el teléfono' },
  { id: 'claro', label: 'Claro' },
  { id: 'oscuro', label: 'Oscuro' },
];

export function SettingsScreen() {
  const settings = useSettingsStore();
  const calendar = useCalendarStore();
  const [limit, setLimit] = useState(formatClock(settings.dayLimitMin));
  const [deadline, setDeadline] = useState(calendar.deadline);
  const [permission, setPermission] = useState(() =>
    typeof Notification === 'undefined' ? 'no-disponible' : Notification.permission,
  );

  return (
    <section className="mx-auto max-w-2xl">
      <Link to="/mas" className="inline-flex min-h-11 items-center gap-1 font-bold text-accent">
        <Icon name="back" className="h-5 w-5" />
        Más
      </Link>
      <h1 className="mt-1 text-2xl font-bold">Ajustes</h1>

      <Group title="Pomodoro">
        <PomodoroRhythm />
        <p className="mt-2 text-sm text-muted">Se aplica a los Pomodoros que prepares desde ahora.</p>
      </Group>

      <Group title="Horario">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            settings.setDayLimit(parseClock(limit));
          }}
        >
          <label className="block">
            <span className="font-bold">Hora límite del día</span>
            <span className="block text-sm text-muted">Te aviso si la hora de fin proyectada la pasa.</span>
            <input type="time" required className={`${input} mt-1`} value={limit} onChange={(e) => setLimit(e.target.value)} />
          </label>
          <button type="submit" className={btn.secondary}>
            Guardar
          </button>
        </form>

        <form
          className="mt-4 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            calendar.setDeadline(deadline);
          }}
        >
          <label className="block">
            <span className="font-bold">Fecha límite de la entrevista</span>
            <span className="block text-sm text-muted">Ahora: {formatDateShort(calendar.deadline)}</span>
            <input type="date" required className={`${input} mt-1`} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </label>
          <button type="submit" className={btn.secondary}>
            Guardar
          </button>
        </form>

        <Switch
          label="Sábados extra de estudio"
          hint="Los sábados cuentan como días de estudio (menos el 2 de enero). Si lo apagas, las jornadas ya puestas en sábado se quedan."
          checked={calendar.rules.extraSaturdays}
          onChange={calendar.setExtraSaturdays}
        />
      </Group>

      <Group title="Avisos">
        <Switch label="Sonido" checked={settings.soundOn} onChange={settings.setSound} />
        <Switch label="Vibración" checked={settings.vibrationOn} onChange={settings.setVibration} />
        <p className="mt-3 text-sm">
          Notificaciones:{' '}
          <strong>
            {permission === 'granted'
              ? 'activadas'
              : permission === 'denied'
                ? 'bloqueadas (actívalas en los ajustes del sitio en Chrome)'
                : permission === 'default'
                  ? 'sin activar'
                  : 'no disponibles en este navegador'}
          </strong>
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {permission === 'default' && (
            <button
              type="button"
              className={btn.secondary}
              onClick={async () => {
                await ensureNotificationPermission();
                setPermission(Notification.permission);
              }}
            >
              Activar notificaciones
            </button>
          )}
          <button
            type="button"
            className={btn.secondary}
            onClick={() => {
              unlockAudio();
              phaseAlert('Prueba de aviso', 'Así suena el cambio de fase del Pomodoro.', {
                sound: settings.soundOn,
                vibration: settings.vibrationOn,
              });
            }}
          >
            Probar aviso
          </button>
        </div>
      </Group>

      <Group title="Tema">
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Tema">
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={settings.theme === t.id}
              className={`${btn.small} ${settings.theme === t.id ? 'border-accent bg-accent text-accent-ink' : ''}`}
              onClick={() => settings.setTheme(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </Group>

      <BackupGroup />
    </section>
  );
}

function BackupGroup() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Backup | null>(null);

  const exportAll = async () => {
    setBusy(true);
    setStatus('Preparando la copia…');
    try {
      const backup = await createBackup();
      const stamp = backup.exportedAt.slice(0, 16).replace(/[-:T]/g, '');
      downloadText(`gestor-estudio-copia-${stamp}.json`, JSON.stringify(backup), 'application/json');
      setStatus(`Copia descargada. ${describeBackup(backup)}`);
    } catch {
      setStatus('No pude crear la copia.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Group title="Copia de seguridad">
      <p className="text-sm text-muted">
        Todo se guarda solo en este teléfono. Exporta una copia de vez en cuando (incluye audios y páginas a mano) y
        guárdala en Drive o en tu computadora.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" className={btn.secondary} onClick={() => void exportAll()} disabled={busy}>
          Exportar todo (JSON)
        </button>
        <button type="button" className={btn.secondary} onClick={() => fileRef.current?.click()} disabled={busy}>
          Importar copia
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Archivo de copia de seguridad"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            e.target.value = '';
            if (!file) return;
            const result = parseBackup(await file.text());
            if ('error' in result) {
              setStatus(result.error);
              setPending(null);
            } else {
              setPending(result.backup);
              setStatus('');
            }
          }}
        />
      </div>

      {pending && (
        <div role="alert" className="mt-3 rounded-xl border-2 border-proyecto bg-proyecto-soft p-3">
          <p className="font-bold">¿Reemplazar todos tus datos con esta copia?</p>
          <p className="mt-1 text-sm">{describeBackup(pending)}</p>
          <p className="mt-1 text-sm">Lo que tienes ahora en el teléfono se borra. No se puede deshacer.</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              className={btn.secondary}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await restoreBackup(pending);
                  // If linked, the restored data must win over the space's copy.
                  if (syncEngine.linked) syncEngine.markAllDirty();
                  window.location.reload();
                } catch {
                  setStatus('No pude restaurar la copia.');
                  setBusy(false);
                }
              }}
            >
              Sí, restaurar
            </button>
            <button type="button" className={btn.secondary} onClick={() => setPending(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      <p className="mt-2 text-sm" aria-live="polite">
        {status}
      </p>
    </Group>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${card} mt-4`}>
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  );
}

function Switch({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        role="switch"
        className="mt-1 h-6 w-6 shrink-0 accent-[var(--accent)]"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>
        <span className="font-bold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
    </label>
  );
}
