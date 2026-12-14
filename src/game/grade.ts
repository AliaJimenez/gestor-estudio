import type { Answer, Exercise, ParsonsChallenge } from './types';

/** True when the answer is right. Pure, so every exercise type is easy to test. */
export function isRight(ex: Exercise, answer: Answer): boolean {
  switch (ex.t) {
    case 'mc':
    case 'bug':
      return answer === ex.a;
    case 'tf':
      return answer === ex.a;
    case 'chips':
      return answer === ex.a;
    case 'match':
      // The match board only reports whether every pair was made without a mistake.
      return answer === 'matched';
    case 'order':
      return Array.isArray(answer) && answer.join('\u0000') === ex.items.join('\u0000');
    case 'en':
      return Array.isArray(answer) && answer.join(' ') === ex.words.join(' ');
  }
}

/** The right answer as text, shown after a miss (empty when it is not useful). */
export function rightAnswerText(ex: Exercise): string {
  switch (ex.t) {
    case 'mc':
      return ex.opts[ex.a];
    case 'tf':
      return ex.a ? 'Verdadero' : 'Falso';
    case 'chips':
      return ex.a;
    case 'bug':
      return `línea ${ex.a + 1}: ${ex.lines[ex.a].trim()}`;
    case 'order':
      return ex.items.join(' → ');
    case 'en':
      return ex.words.join(' ');
    case 'match':
      return '';
  }
}

/** Question and answer for a review card made from a missed exercise. */
export function reviewCard(ex: Exercise): { front: string; back: string } {
  const prompt =
    ex.t === 'tf' ? `${ex.q}\n${ex.statement}` : ex.t === 'en' ? `En inglés: ${ex.es}` : 'code' in ex && typeof ex.code === 'string' ? `${ex.q}\n${ex.code}` : ex.t === 'chips' ? `${ex.q}\n${ex.code[0]}___${ex.code[1]}` : ex.q;
  const answer = ex.t === 'match' ? ex.pairs.map(([a, b]) => `${a} → ${b}`).join('\n') : rightAnswerText(ex);
  return { front: prompt, back: `${answer}\n\n${ex.why}`.trim() };
}

/** Parsons challenge: the chosen lines must be exactly the right ones in the right order (indentation ignored). */
export function parsonsRight(ch: ParsonsChallenge, chosen: string[]): boolean {
  const norm = (l: string) => l.trim();
  return chosen.length === ch.lines.length && chosen.every((l, i) => norm(l) === norm(ch.lines[i]));
}

/** XP for a right answer: more with a combo, a single point for exercises that were missed before. */
export function xpFor(combo: number, wasMissed: boolean): number {
  return wasMissed ? 1 : 1 + Math.min(combo, 5);
}

export const LEVEL_BONUS_XP = 5;
export const CHALLENGE_XP = 20;
export const STORY_XP = 2;
export const DAILY_GOAL_XP = 30;
