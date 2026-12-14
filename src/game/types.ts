/*
 * Content types of the game: exercises (theory, Duolingo-like) and challenges (practice, Codédex-like).
 * Lessons live in src/content/lessons/<unit file>.json; stories in src/content/stories and series.
 */

interface Base {
  /** The question shown on top. */
  q: string;
  /** Short explanation shown after answering, right or wrong. */
  why: string;
}

/** Multiple choice; `a` is the index of the right option. */
export interface ChoiceExercise extends Base {
  t: 'mc';
  code?: string;
  opts: string[];
  a: number;
}

/** True or false. */
export interface TrueFalseExercise extends Base {
  t: 'tf';
  statement: string;
  a: boolean;
}

/** Fill the gap in a line of code with one chip: code[0] + answer + code[1]. */
export interface ChipsExercise extends Base {
  t: 'chips';
  code: [string, string];
  opts: string[];
  a: string;
}

/** Pair each left item with its right item. */
export interface MatchExercise extends Base {
  t: 'match';
  pairs: [string, string][];
}

/** Tap the line that has the bug; `a` is its index. */
export interface BugExercise extends Base {
  t: 'bug';
  lines: string[];
  a: number;
}

/** Put the items in order (they are listed here in the right order). */
export interface OrderExercise extends Base {
  t: 'order';
  items: string[];
}

/** Build the English sentence from words; `extra` are distractors. */
export interface EnglishExercise extends Base {
  t: 'en';
  es: string;
  words: string[];
  extra: string[];
}

export type Exercise =
  | ChoiceExercise
  | TrueFalseExercise
  | ChipsExercise
  | MatchExercise
  | BugExercise
  | OrderExercise
  | EnglishExercise;

export type ExerciseType = Exercise['t'];

/** What the player answered, per exercise type. */
export type Answer = number | boolean | string | string[] | 'matched' | 'missed';

export interface Level {
  id: string;
  title: string;
  exercises: Exercise[];
}

/** A test of a code challenge: a JS function body that returns true, or a message saying what went wrong. */
export interface CodeTest {
  name: string;
  run: string;
}

/** A rule the source code must follow (checked on the text, before running). */
export interface SourceRule {
  name: string;
  pattern: string;
  message: string;
}

/** Write real TypeScript; it runs in a Worker against tests. */
export interface CodeChallenge {
  kind: 'code';
  title: string;
  /** Mission text; may use `code` in backticks. */
  story: string;
  starter: string;
  solution: string;
  hint: string;
  tests: CodeTest[];
  rules?: SourceRule[];
}

/** Put lines of code in order (for Rust, SQL, Docker... that cannot run in the browser). */
export interface ParsonsChallenge {
  kind: 'parsons';
  title: string;
  story: string;
  language: string;
  /** Lines in the right order. */
  lines: string[];
  /** Lines that do not belong. */
  distractors: string[];
  hint: string;
}

export type Challenge = CodeChallenge | ParsonsChallenge;

export interface UnitLessons {
  unit: string;
  levels: Level[];
  challenge: Challenge;
}

/* ---- stories ---- */

export interface Scene {
  k: string;
  say: string;
  en: string;
  [field: string]: unknown;
}

export interface Story {
  id: string;
  title: string;
  scenes: Scene[];
}

export interface Episode extends Story {
  unit: string;
  episode: number;
}

export interface Unit {
  id: string;
  title: string;
  dayId: string;
  badge: string;
  file: string;
}
