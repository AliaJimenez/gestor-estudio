import { Link } from 'react-router';
import { btn } from '../components/ui';

export function NotFoundScreen() {
  return (
    <section>
      <h1 className="text-2xl font-bold">Página no encontrada</h1>
      <Link to="/" className={`${btn.secondary} mt-4`}>
        Ir a Hoy
      </Link>
    </section>
  );
}
