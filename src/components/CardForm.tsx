import { useState } from 'react';
import { findDay, PLAN } from '../data/plan';
import { BLOCK_TYPE_LABEL } from '../domain/blocks';
import { btn, input } from './ui';

export interface CardDraft {
  front: string;
  back: string;
  dayId?: string;
  blockId?: string;
}

interface CardFormProps {
  initial?: CardDraft;
  /** Hide the day/block pickers (e.g. when adding from a block, the link is fixed). */
  fixedLink?: { dayId: string; blockId: string };
  submitLabel?: string;
  onSave: (draft: CardDraft) => void;
  onCancel?: () => void;
}

/** Front/back editor, optionally linked to a day and a block. */
export function CardForm({ initial, fixedLink, submitLabel = 'Guardar tarjeta', onSave, onCancel }: CardFormProps) {
  const [front, setFront] = useState(initial?.front ?? '');
  const [back, setBack] = useState(initial?.back ?? '');
  const [dayId, setDayId] = useState(initial?.dayId ?? '');
  const [blockId, setBlockId] = useState(initial?.blockId ?? '');
  const day = dayId ? findDay(dayId) : undefined;
  const valid = front.trim() !== '' && back.trim() !== '';
  const prefix = initial?.front ? 'edit' : fixedLink ? `quick-${fixedLink.blockId}` : 'new';

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        onSave({
          front,
          back,
          ...(fixedLink ?? { dayId: dayId || undefined, blockId: blockId || undefined }),
        });
        if (!initial) {
          setFront('');
          setBack('');
        }
      }}
    >
      <div>
        <label htmlFor={`${prefix}-front`} className="font-bold">
          Frente (pregunta)
        </label>
        <textarea
          id={`${prefix}-front`}
          rows={2}
          className={`${input} mt-1 w-full py-2`}
          value={front}
          onChange={(e) => setFront(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor={`${prefix}-back`} className="font-bold">
          Reverso (respuesta)
        </label>
        <textarea
          id={`${prefix}-back`}
          rows={3}
          className={`${input} mt-1 w-full py-2`}
          value={back}
          onChange={(e) => setBack(e.target.value)}
        />
      </div>
      {!fixedLink && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="font-bold">Día (opcional)</span>
            <select
              className={`${input} mt-1 w-full`}
              value={dayId}
              onChange={(e) => {
                setDayId(e.target.value);
                setBlockId('');
              }}
            >
              <option value="">Sin día</option>
              {PLAN.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="font-bold">Bloque (opcional)</span>
            <select
              className={`${input} mt-1 w-full`}
              value={blockId}
              disabled={!day}
              onChange={(e) => setBlockId(e.target.value)}
            >
              <option value="">Sin bloque</option>
              {day?.blocks.map((b) => (
                <option key={b.id} value={b.id}>
                  {BLOCK_TYPE_LABEL[b.type]}: {b.title}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={btn.secondary} disabled={!valid}>
          {submitLabel}
        </button>
        {onCancel && (
          <button type="button" className={btn.secondary} onClick={onCancel}>
            Cancelar
          </button>
        )}
      </div>
    </form>
  );
}
