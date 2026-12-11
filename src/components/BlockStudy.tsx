import { useEffect, useRef, useState } from 'react';
import { INTERLEAVE_TIP, STUDY_METHODS } from '../data/studyMethods';
import type { BlockType, Day } from '../data/types';
import { hostOf, suggestedResourceMinutes } from '../domain/blocks';
import { checkedResourceIds } from '../domain/dayLog';
import { localMinutes } from '../domain/time';
import { useDayLogStore } from '../store/dayLogStore';
import { useStudyStore } from '../store/studyStore';
import { Icon } from './Icon';

/** Big tap target for a checkbox row (the whole row is the label). */
const checkRow = 'flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface p-3';
const checkbox = 'mt-0.5 h-6 w-6 shrink-0 accent-[var(--accent)]';

/** Resources of a day in study order, each with a checkbox and an "open" button. */
export function ResourceList({ day }: { day: Day }) {
  const log = useDayLogStore((s) => s.logs[day.id]);
  const toggleResource = useDayLogStore((s) => s.toggleResource);
  const checked = checkedResourceIds(log);
  const minutes = suggestedResourceMinutes(day);
  const doneCount = day.resources.filter((r) => checked.has(r.id)).length;

  return (
    <>
      <p className="mb-2 text-sm text-muted">
        {doneCount} de {day.resources.length} completados
      </p>
      <ol className="space-y-2">
        {day.resources.map((resource, position) => {
          const isChecked = checked.has(resource.id);
          return (
            <li key={resource.id} className="flex items-center gap-2">
              <label className={`${checkRow} flex-1 items-center`}>
                <input
                  type="checkbox"
                  className={checkbox}
                  checked={isChecked}
                  onChange={() => toggleResource(day.id, resource.id, Math.floor(localMinutes(new Date())))}
                />
                <span className="min-w-0 flex-1">
                  <span className={`block font-bold leading-snug ${isChecked ? 'text-muted line-through' : ''}`}>
                    {position + 1}. {resource.title}
                  </span>
                  <span className="block text-sm text-muted">
                    {hostOf(resource.url)} · aprox. {minutes} min
                  </span>
                </span>
              </label>
              <a
                href={resource.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir ${resource.title} en otra pestaña`}
                className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-line bg-surface text-accent"
              >
                <Icon name="external" className="h-5 w-5" />
              </a>
            </li>
          );
        })}
      </ol>
    </>
  );
}

/** "Cómo estudiarlo": the method for the block type as a checklist. */
export function StudySteps({ blockKey, type }: { blockKey: string; type: BlockType }) {
  const ticked = useStudyStore((s) => s.steps[blockKey]) ?? [];
  const toggleStep = useStudyStore((s) => s.toggleStep);
  return (
    <>
      <ol className="space-y-2">
        {STUDY_METHODS[type].map((step, i) => (
          <li key={step}>
            <label className={checkRow}>
              <input
                type="checkbox"
                className={checkbox}
                checked={ticked.includes(i)}
                onChange={() => toggleStep(blockKey, i)}
              />
              <span className={ticked.includes(i) ? 'text-muted line-through' : ''}>
                {i + 1}. {step}
              </span>
            </label>
          </li>
        ))}
      </ol>
      {type === 'practica' && <p className="mt-3 text-sm text-muted">{INTERLEAVE_TIP}</p>}
    </>
  );
}

/** Free-text notes, saved automatically half a second after you stop typing. */
export function BlockNotes({ blockKey }: { blockKey: string }) {
  const saved = useStudyStore((s) => s.notes[blockKey]) ?? '';
  const setNotes = useStudyStore((s) => s.setNotes);
  const [text, setText] = useState(saved);
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onChange = (value: string) => {
    setText(value);
    setStatus('saving');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      setNotes(blockKey, value);
      setStatus('saved');
    }, 500);
  };

  return (
    <div>
      <label htmlFor={`notes-${blockKey}`} className="sr-only">
        Notas del bloque
      </label>
      <textarea
        id={`notes-${blockKey}`}
        rows={6}
        className="w-full rounded-xl border border-line bg-surface p-3 text-ink"
        placeholder="Con tus palabras: qué entendiste, dudas, errores…"
        value={text}
        onChange={(e) => onChange(e.target.value)}
        // Save immediately if the user leaves the field before the delay.
        onBlur={() => {
          window.clearTimeout(timer.current);
          if (text !== saved) {
            setNotes(blockKey, text);
            setStatus('saved');
          }
        }}
      />
      <p className="mt-1 text-sm text-muted" aria-live="polite">
        {status === 'saving' ? 'Guardando…' : status === 'saved' ? 'Guardado' : ' '}
      </p>
    </div>
  );
}
