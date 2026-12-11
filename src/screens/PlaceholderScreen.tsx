interface PlaceholderScreenProps {
  title: string;
  milestone?: number;
}

/** Temporary screen for features that arrive in later milestones. */
export function PlaceholderScreen({ title, milestone }: PlaceholderScreenProps) {
  return (
    <section>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 text-muted">
        {milestone ? `Esta pantalla llega en el hito ${milestone}.` : 'No hay nada aquí.'}
      </p>
    </section>
  );
}
