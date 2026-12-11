import type { Block } from '../data/types';
import { doneBlockIds, type DayLog } from './dayLog';
import { originalBlockId } from './stats';

/*
 * Day closure: the day only counts as completed after you explain, from memory, what you learned.
 * The app does not grade the content; it only enforces a minimum effort in ONE of three ways:
 *   - writing at least 300 characters
 *   - recording at least 90 seconds (all recordings of the closure added up)
 *   - drawing at least one page by hand
 * plus a self-assessment for every topic and the day's energy.
 */

export const MIN_TEXT_CHARS = 300;
export const MIN_AUDIO_SECONDS = 90;
export const MAX_GUIDE_QUESTIONS = 5;
export const REINFORCEMENT_MINUTES = 10;
/** Topics rated at or below this get suggested cards and a reinforcement block. */
export const WEAK_RATING = 2;

export interface Recording {
  id: string;
  durationSec: number;
}

export interface DrawnPage {
  id: string;
  hasStrokes: boolean;
}

/** Work in progress, saved as you go so nothing is lost if you leave the screen. */
export interface ClosureDraft {
  questions: string[];
  text: string;
  transcript: string;
  recordings: Recording[];
  pages: DrawnPage[];
  /** blockId -> 1..5 "¿Pude explicarlo sin mirar mis notas?" */
  ratings: Record<string, number>;
  energy?: number;
  focusHours?: number;
  englishLine: string;
}

export interface TopicRating {
  blockId: string;
  title: string;
  rating: number;
}

/** What is stored once the day is closed (shown in the learning journal). */
export interface Closure {
  dayId: string;
  closedAt: string;
  questions: string[];
  text: string;
  transcript: string;
  audioIds: string[];
  pageIds: string[];
  ratings: TopicRating[];
  energy: number;
  focusHours: number;
  englishLine: string;
}

// ---------------------------------------------------------------------------

/** One guide question per block (by type), plus a final "what is still weak" question. 3 to 5 in total. */
export function guideQuestions(blocks: readonly Block[]): string[] {
  const perBlock = blocks.map((b) => {
    const description = b.description.replace(/\.\s*$/, '');
    switch (b.type) {
      case 'teoria':
        return `Explica sin mirar tus notas lo que aprendiste en «${b.title}» (${description}).`;
      case 'practica':
        return `¿Cómo resolviste «${b.title}»? Cuenta los pasos y el error más difícil que encontraste.`;
      case 'proyecto':
        return `¿Qué cambiaste hoy en scraping-lab con «${b.title}» y cómo lo probaste?`;
      case 'repaso':
        return `Resume lo más importante del día como si lo contaras en una entrevista («${b.title}»).`;
    }
  });
  const unique = [...new Set(perBlock)].slice(0, MAX_GUIDE_QUESTIONS - 1);
  return [...unique, '¿Qué todavía no podrías explicar y qué vas a reforzar en la próxima jornada?'];
}

export function emptyDraft(blocks: readonly Block[]): ClosureDraft {
  return {
    questions: guideQuestions(blocks),
    text: '',
    transcript: '',
    recordings: [],
    pages: [],
    ratings: {},
    englishLine: '',
  };
}

/** The closure becomes available once every block of the jornada is finished. */
export function canStartClosure(blocks: readonly Block[], log: DayLog | undefined): boolean {
  const done = doneBlockIds(log);
  return blocks.length > 0 && blocks.every((b) => done.has(b.id));
}

/** Topics to self-assess: one per block, recovery copies merged with their original. */
export function closureTopics(blocks: readonly Block[]): { blockId: string; title: string }[] {
  const seen = new Set<string>();
  const topics: { blockId: string; title: string }[] = [];
  for (const b of blocks) {
    const id = originalBlockId(b.id);
    if (seen.has(id)) continue;
    seen.add(id);
    topics.push({ blockId: id, title: b.title });
  }
  return topics;
}

export interface ClosureCheck {
  textChars: number;
  audioSeconds: number;
  drawnPages: number;
  textOk: boolean;
  audioOk: boolean;
  drawingOk: boolean;
  /** At least one of the three ways is complete. */
  answerOk: boolean;
  ratingsOk: boolean;
  energyOk: boolean;
  canClose: boolean;
  /** Human-readable list of what is still missing. */
  missing: string[];
}

export function checkClosure(draft: ClosureDraft, topics: readonly { blockId: string }[]): ClosureCheck {
  const textChars = draft.text.trim().length;
  const audioSeconds = draft.recordings.reduce((s, r) => s + r.durationSec, 0);
  const drawnPages = draft.pages.filter((p) => p.hasStrokes).length;
  const textOk = textChars >= MIN_TEXT_CHARS;
  const audioOk = audioSeconds >= MIN_AUDIO_SECONDS;
  const drawingOk = drawnPages >= 1;
  const answerOk = textOk || audioOk || drawingOk;
  const ratingsOk = topics.every((t) => {
    const r = draft.ratings[t.blockId];
    return r !== undefined && r >= 1 && r <= 5;
  });
  const energyOk = draft.energy !== undefined && draft.energy >= 1 && draft.energy <= 5;

  const missing: string[] = [];
  if (!answerOk) {
    missing.push(
      `Responde de una forma: escribe ${MIN_TEXT_CHARS} caracteres (llevas ${textChars}), ` +
        `graba ${MIN_AUDIO_SECONDS} s (llevas ${Math.round(audioSeconds)}) o dibuja una página.`,
    );
  }
  if (!ratingsOk) missing.push('Autoevalúa todos los temas del día.');
  if (!energyOk) missing.push('Indica tu energía del día.');

  return {
    textChars,
    audioSeconds,
    drawnPages,
    textOk,
    audioOk,
    drawingOk,
    answerOk,
    ratingsOk,
    energyOk,
    canClose: answerOk && ratingsOk && energyOk,
    missing,
  };
}

/** Builds the stored closure. Returns undefined if the minimum is not met. */
export function buildClosure(
  dayId: string,
  draft: ClosureDraft,
  topics: readonly { blockId: string; title: string }[],
  closedAt: string,
): Closure | undefined {
  if (!checkClosure(draft, topics).canClose) return undefined;
  return {
    dayId,
    closedAt,
    questions: draft.questions.filter((q) => q.trim() !== ''),
    text: draft.text.trim(),
    transcript: draft.transcript.trim(),
    audioIds: draft.recordings.map((r) => r.id),
    pageIds: draft.pages.filter((p) => p.hasStrokes).map((p) => p.id),
    ratings: topics.map((t) => ({ ...t, rating: draft.ratings[t.blockId] })),
    energy: draft.energy!,
    focusHours: draft.focusHours ?? 0,
    englishLine: draft.englishLine.trim(),
  };
}

export function weakTopics(closure: Pick<Closure, 'ratings'>): TopicRating[] {
  return closure.ratings.filter((r) => r.rating <= WEAK_RATING);
}

export interface SuggestedCard {
  front: string;
  back: string;
  dayId: string;
  blockId: string;
}

/** One suggested card per weak topic, built from the block itself. The user approves or edits them. */
export function suggestedCards(dayId: string, weak: readonly TopicRating[], blocks: readonly Block[]): SuggestedCard[] {
  return weak.map((w) => {
    const block = blocks.find((b) => originalBlockId(b.id) === w.blockId);
    return {
      front: `Explica sin mirar: ${w.title}`,
      back: block?.description ?? w.title,
      dayId,
      blockId: w.blockId,
    };
  });
}

/** A single 10-minute block that revisits every weak topic at the start of the next study day. */
export function reinforcementBlock(dayId: string, weak: readonly TopicRating[]): Block | undefined {
  if (weak.length === 0) return undefined;
  return {
    id: `${dayId}-refuerzo`,
    type: 'repaso',
    title: `Refuerzo: ${weak.map((w) => w.title).join(', ')}`,
    description: 'Explica de memoria estos temas que calificaste con 1 o 2 en el cierre, y revisa tus tarjetas.',
    durationMin: REINFORCEMENT_MINUTES,
    breakAfterMin: 0,
  };
}

