/** The four kinds of study block. Values are Spanish because they come from the plan data. */
export type BlockType = 'teoria' | 'practica' | 'proyecto' | 'repaso';

/** ISO calendar date, e.g. "2026-12-11". Always a local date (America/Santo_Domingo). */
export type IsoDate = string;

/** Local wall-clock time, "HH:MM" in 24h format. */
export type ClockTime = string;

export interface Block {
  /** Stable id, e.g. "d01-b1". */
  id: string;
  type: BlockType;
  title: string;
  description: string;
  durationMin: number;
  /** Fixed break that follows this block (0 = no break). */
  breakAfterMin: number;
}

export interface Resource {
  /** Stable id, e.g. "d01-r1". */
  id: string;
  url: string;
  /** Human-readable title deduced from the URL. */
  title: string;
}

/** One "jornada" of the plan. The original date never changes; rescheduling lives elsewhere. */
export interface Day {
  /** Stable id, e.g. "d01". */
  id: string;
  label: string;
  originalDate: IsoDate;
  plannedStart: ClockTime;
  /** Resources in the order they must be studied. */
  resources: Resource[];
  /** Consecutive blocks of the day. */
  blocks: Block[];
}
