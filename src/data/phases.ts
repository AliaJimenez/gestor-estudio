/**
 * Phases used by the Progress screen. The original plan has no phases, so they are
 * grouped by topic from the days' own content.
 */
export interface PlanPhase {
  id: string;
  title: string;
  dayIds: readonly string[];
}

export const PHASES: readonly PlanPhase[] = [
  { id: 'ts', title: 'TypeScript', dayIds: ['d01', 'd02'] },
  { id: 'react', title: 'React, Tailwind y tests', dayIds: ['d03', 'd04', 'd05'] },
  { id: 'scraping', title: 'HTTP, SQL y scraping', dayIds: ['d06', 'd07', 'd08', 'd09'] },
  { id: 'rust', title: 'Rust, Axum y API', dayIds: ['d10', 'd11', 'd12'] },
  { id: 'final', title: 'Integración y simulacro', dayIds: ['d13', 'd14'] },
];
