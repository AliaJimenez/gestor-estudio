import { findDay } from '../data/plan';
import type { Card } from './sm2';

/*
 * CSV export/import compatible with Anki / AnkiDroid ("Import file" -> text with separators).
 *
 * Export: comma-separated, quoted per RFC 4180, with Anki's header lines:
 *   #separator:Comma
 *   #html:false
 *   #tags column:3
 * Columns: Front, Back, Tags.
 *
 * Import: accepts comma, semicolon or tab files (read from "#separator:" or guessed from the
 * first data line). Lines starting with "#" are headers. The first two columns are front and back.
 */

function quote(field: string): string {
  return /[",\n\r]/.test(field) ? `"${field.replace(/"/g, '""')}"` : field;
}

/** Anki tags cannot contain spaces. */
function tagsFor(card: Card): string {
  const tags = ['gestor-estudio'];
  const day = card.dayId ? findDay(card.dayId) : undefined;
  if (day) {
    // "Día 4" -> "dia-4" (ASCII, no spaces)
    tags.push(day.label.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/\s+/g, '-'));
  }
  if (card.blockId && day) {
    const block = day.blocks.find((b) => b.id === card.blockId);
    if (block) tags.push(block.type);
  }
  return tags.join(' ');
}

export function cardsToCsv(cards: readonly Card[]): string {
  const lines = ['#separator:Comma', '#html:false', '#tags column:3'];
  for (const card of cards) lines.push([card.front, card.back, tagsFor(card)].map(quote).join(','));
  return lines.join('\n') + '\n';
}

type Separator = ',' | ';' | '\t';

const SEPARATOR_NAMES: Record<string, Separator> = {
  comma: ',',
  semicolon: ';',
  tab: '\t',
  ',': ',',
  ';': ';',
};

function guessSeparator(line: string): Separator {
  const counts: [Separator, number][] = [
    ['\t', line.split('\t').length],
    [';', line.split(';').length],
    [',', line.split(',').length],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][1] > 1 ? counts[0][0] : ',';
}

/** Splits CSV text into rows, honoring quotes (which may contain separators and newlines). */
export function parseCsv(text: string, separator: Separator): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === separator) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export interface ImportedCard {
  front: string;
  back: string;
}

export function csvToCards(text: string): ImportedCard[] {
  const clean = text.replace(/^﻿/, ''); // Excel adds a BOM
  const lines = clean.split(/\r?\n/);
  let separator: Separator | undefined;
  for (const line of lines) {
    const match = /^#separator:(.+)$/i.exec(line.trim());
    if (match) separator = SEPARATOR_NAMES[match[1].trim().toLowerCase()];
  }
  const firstData = lines.find((l) => l.trim() !== '' && !l.startsWith('#')) ?? '';
  separator ??= guessSeparator(firstData);

  // Drop header lines before parsing so a "#" inside a quoted field is kept.
  const body = lines.filter((l) => !l.startsWith('#')).join('\n');
  return parseCsv(body, separator)
    .map((cols) => ({ front: (cols[0] ?? '').trim(), back: (cols[1] ?? '').trim() }))
    .filter((c) => c.front !== '' && c.back !== '');
}
