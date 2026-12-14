import { Link } from 'react-router';
import { Icon } from '../components/Icon';

const LINKS = [
  { to: '/simulacro', title: 'Simulacro de entrevista', hint: 'Preguntas al azar, cronómetro y grabación' },
  { to: '/progreso', title: 'Progreso', hint: 'Avance por fase, horas y lista final' },
  { to: '/diario', title: 'Diario y errores', hint: 'Cierres del día y registro de errores' },
  { to: '/sincronizar', title: 'Sincronizar dispositivos', hint: 'Laptop y teléfono con los mismos datos y avisos' },
  { to: '/cambios', title: 'Cambios del calendario', hint: 'Días movidos, con deshacer' },
  { to: '/ajustes', title: 'Ajustes', hint: 'Pomodoro, hora límite, fecha límite, copia de seguridad' },
];

export function MoreScreen() {
  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Más</h1>
      <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
        {LINKS.map((l) => (
          <li key={l.to}>
            <Link to={l.to} className="flex min-h-16 items-center gap-3 px-4 py-3">
              <span className="flex-1">
                <span className="block font-bold">{l.title}</span>
                <span className="block text-sm text-muted">{l.hint}</span>
              </span>
              <Icon name="next" className="h-5 w-5 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
