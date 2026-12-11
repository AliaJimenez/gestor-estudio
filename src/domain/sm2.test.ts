import { describe, expect, it } from 'vitest';
import { cardsToCsv, csvToCards } from './csv';
import { dueCards, intervalLabel, MIN_EASE, newCard, nextInterval, review, type Card } from './sm2';

const TODAY = '2026-12-11';
const card = (overrides: Partial<Card> = {}): Card => ({ ...newCard('c1', '¿Qué es unknown?', 'Un any seguro', TODAY), ...overrides });

describe('SM-2 intervals', () => {
  it('a new card is due today', () => {
    expect(dueCards([card()], TODAY)).toHaveLength(1);
  });

  it('"Bien" goes 1 day, then 3 days, then grows by the ease', () => {
    let c = review(card(), 'bien', TODAY);
    expect(c).toMatchObject({ intervalDays: 1, due: '2026-12-12', reps: 1, ease: 2.5 });
    c = review(c, 'bien', '2026-12-12');
    expect(c).toMatchObject({ intervalDays: 3, due: '2026-12-15', reps: 2 });
    c = review(c, 'bien', '2026-12-15');
    expect(c).toMatchObject({ intervalDays: 8, due: '2026-12-23' }); // round(3 * 2.5)
  });

  it('"Otra vez" resets the card, lowers the ease and keeps it due today', () => {
    const learned = card({ reps: 3, intervalDays: 8 });
    const c = review(learned, 'otra-vez', TODAY);
    expect(c).toMatchObject({ intervalDays: 0, due: TODAY, reps: 0, lapses: 1, ease: 2.3 });
  });

  it('"Difícil" grows slowly and lowers the ease; "Fácil" jumps and raises it', () => {
    const learned = card({ reps: 2, intervalDays: 3 });
    expect(review(learned, 'dificil', TODAY)).toMatchObject({ intervalDays: 4, ease: 2.35 });
    expect(review(learned, 'facil', TODAY)).toMatchObject({ intervalDays: 10, ease: 2.65 }); // round(3*2.5*1.3)
    expect(nextInterval(card(), 'facil')).toBe(3);
    expect(nextInterval(card(), 'dificil')).toBe(1);
  });

  it('the interval always grows at least one day after a success', () => {
    const lowEase = card({ reps: 4, intervalDays: 1, ease: MIN_EASE });
    expect(nextInterval(lowEase, 'bien')).toBe(2);
    expect(nextInterval(lowEase, 'dificil')).toBe(2);
  });

  it('ease never drops below 1.3', () => {
    let c = card();
    for (let i = 0; i < 20; i++) c = review(c, 'otra-vez', TODAY);
    expect(c.ease).toBe(MIN_EASE);
  });

  it('lists due cards oldest first and labels intervals', () => {
    const a = card({ id: 'a', due: '2026-12-10' });
    const b = card({ id: 'b', due: '2026-12-11' });
    const later = card({ id: 'c', due: '2026-12-12' });
    expect(dueCards([later, b, a], TODAY).map((c) => c.id)).toEqual(['a', 'b']);
    expect(intervalLabel(0)).toBe('hoy');
    expect(intervalLabel(1)).toBe('1 día');
    expect(intervalLabel(3)).toBe('3 días');
  });
});

describe('Anki CSV', () => {
  it('exports with Anki headers, quoting and tags', () => {
    const csv = cardsToCsv([
      newCard('1', 'useEffect, ¿cuándo corre?', 'Después del render.\nDepende del arreglo "deps".', TODAY, {
        dayId: 'd04',
        blockId: 'd04-b1',
      }),
    ]);
    expect(csv).toBe(
      '#separator:Comma\n#html:false\n#tags column:3\n' +
        '"useEffect, ¿cuándo corre?","Después del render.\nDepende del arreglo ""deps"".",gestor-estudio dia-4 teoria\n',
    );
  });

  it('round-trips through import', () => {
    const cards = [newCard('1', 'a, b', 'c "d"\ne', TODAY), newCard('2', 'Option', 'Some o None', TODAY)];
    expect(csvToCards(cardsToCsv(cards))).toEqual([
      { front: 'a, b', back: 'c "d"\ne' },
      { front: 'Option', back: 'Some o None' },
    ]);
  });

  it('imports tab and semicolon files and skips incomplete rows', () => {
    expect(csvToCards('front\tback\nsolo frente\n')).toEqual([{ front: 'front', back: 'back' }]);
    expect(csvToCards('﻿SQL;Structured Query Language\r\nJOIN;Une tablas\r\n')).toEqual([
      { front: 'SQL', back: 'Structured Query Language' },
      { front: 'JOIN', back: 'Une tablas' },
    ]);
  });
});
