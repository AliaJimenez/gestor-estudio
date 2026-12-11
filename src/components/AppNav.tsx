import { NavLink } from 'react-router';
import { Icon, type IconName } from './Icon';

const ITEMS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Hoy', icon: 'today' },
  { to: '/horario', label: 'Horario', icon: 'schedule' },
  { to: '/tarjetas', label: 'Tarjetas', icon: 'cards' },
  { to: '/simulacro', label: 'Simulacro', icon: 'mic' },
  { to: '/mas', label: 'Más', icon: 'more' },
];

/** Bottom tab bar on phones, left rail on wide screens. */
export function AppNav() {
  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]
                 md:inset-y-0 md:left-0 md:right-auto md:w-24 md:border-t-0 md:border-r md:pb-0 md:pt-6"
    >
      <ul className="mx-auto flex max-w-xl justify-around md:flex-col md:justify-start md:gap-2">
        {ITEMS.map((item) => (
          <li key={item.to} className="flex-1 md:flex-none">
            <NavLink
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-xs font-bold ${
                  isActive ? 'text-accent' : 'text-muted'
                }`
              }
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
