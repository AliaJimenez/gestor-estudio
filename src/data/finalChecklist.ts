/** Final preparation checklist, built from the deliverables named in the plan. */
export interface ChecklistItem {
  id: string;
  text: string;
}

export const FINAL_CHECKLIST: readonly ChecklistItem[] = [
  { id: 'docker', text: 'scraping-lab corre con docker compose (Postgres, API y crawler).' },
  { id: 'tests-ts', text: 'Tests en verde en web/ y api/ (npm test).' },
  { id: 'tests-rust', text: 'Tests de Rust en verde (cargo test) y clippy sin advertencias.' },
  { id: 'readme', text: 'README en inglés: cómo correr el crawler, levantar la API y probar todo.' },
  { id: 'prs', text: 'PRs listos con descripción en inglés: qué cambia, por qué, cómo probarlo, riesgos.' },
  { id: 'logs', text: 'Logs con pino y tracing; sé encontrar un selector roto solo con los logs.' },
  { id: 'mock-tech', text: 'Simulacro técnico grabado y escuchado.' },
  { id: 'mock-en', text: 'Simulacro en inglés grabado y escuchado.' },
  { id: 'live-coding', text: 'Live coding practicado: HTML a objetos tipados con un test.' },
  { id: 'demo', text: 'Demo de 5 minutos de scraping-lab preparada, como para un cliente.' },
  { id: 'questions', text: '5 preguntas para el entrevistador preparadas.' },
  { id: 'cards', text: 'Tarjetas al día (ninguna pendiente).' },
];
