import { useRef, useState } from 'react';
import { CardForm } from '../components/CardForm';
import { btn, card as cardClass, input } from '../components/ui';
import { findDay, PLAN } from '../data/plan';
import { BLOCK_TYPE_LABEL } from '../domain/blocks';
import { cardsToCsv, csvToCards } from '../domain/csv';
import { dueCards, GRADES, intervalLabel, nextInterval, type Card } from '../domain/sm2';
import { formatDateShort } from '../domain/time';
import { useToday } from '../hooks/useToday';
import { downloadText } from '../lib/download';
import { useCardsStore } from '../store/cardsStore';

export function CardsScreen() {
  const today = useToday();
  const cards = useCardsStore((s) => s.cards);
  const due = dueCards(cards, today);
  const [reviewing, setReviewing] = useState(false);

  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-2xl font-bold">Tarjetas</h1>
      <p className="mt-1 text-muted">
        <strong className="text-ink">{due.length}</strong> pendientes hoy · {cards.length} en total
      </p>

      {reviewing ? (
        <ReviewSession initialIds={due.map((c) => c.id)} onExit={() => setReviewing(false)} />
      ) : (
        <>
          <button
            type="button"
            className={`${btn.primary} mt-4 w-full`}
            disabled={due.length === 0}
            onClick={() => setReviewing(true)}
          >
            {due.length === 0 ? 'Nada pendiente hoy' : `Repasar ahora (${due.length})`}
          </button>
          <NewCard />
          <CardList cards={cards} />
          <AnkiTools cards={cards} />
        </>
      )}
    </section>
  );
}

/** One card at a time: think, reveal, grade. "Otra vez" sends the card to the end of the session. */
function ReviewSession({ initialIds, onExit }: { initialIds: string[]; onExit: () => void }) {
  const cards = useCardsStore((s) => s.cards);
  const grade = useCardsStore((s) => s.grade);
  const [queue, setQueue] = useState(initialIds);
  const [revealed, setRevealed] = useState(false);
  const [reviewed, setReviewed] = useState(0);
  const current = cards.find((c) => c.id === queue[0]);

  if (!current) {
    return (
      <div className={`${cardClass} mt-4 text-center`} role="status">
        <p className="text-xl font-bold">Terminaste el repaso de hoy.</p>
        <p className="mt-1 text-muted">{reviewed} respuestas.</p>
        <button type="button" className={`${btn.secondary} mt-4`} onClick={onExit}>
          Volver a las tarjetas
        </button>
      </div>
    );
  }

  return (
    <div className="mt-4">
      <p className="text-sm text-muted">Quedan {queue.length}</p>
      <div className={`${cardClass} mt-2 min-h-48`}>
        <p className="text-sm font-bold uppercase tracking-wide text-muted">Pregunta</p>
        <p className="mt-1 whitespace-pre-wrap text-xl font-bold">{current.front}</p>
        {revealed && (
          <>
            <hr className="my-4 border-line" />
            <p className="text-sm font-bold uppercase tracking-wide text-muted">Respuesta</p>
            <p className="mt-1 whitespace-pre-wrap text-lg">{current.back}</p>
          </>
        )}
      </div>
      {!revealed ? (
        <button type="button" className={`${btn.primary} mt-4 w-full`} onClick={() => setRevealed(true)}>
          Mostrar respuesta
        </button>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="¿Cómo te fue?">
          {GRADES.map(({ grade: g, label }) => (
            <button
              key={g}
              type="button"
              className={`${btn.secondary} flex-col gap-0 py-2`}
              onClick={() => {
                grade(current.id, g);
                setReviewed((n) => n + 1);
                setRevealed(false);
                setQueue((q) => (g === 'otra-vez' ? [...q.slice(1), q[0]] : q.slice(1)));
              }}
            >
              <span>{label}</span>
              <span className="text-xs font-normal text-muted">{intervalLabel(nextInterval(current, g))}</span>
            </button>
          ))}
        </div>
      )}
      <button type="button" className={`${btn.link} mt-4`} onClick={onExit}>
        Salir del repaso
      </button>
    </div>
  );
}

function NewCard() {
  const add = useCardsStore((s) => s.add);
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <div className="mt-6">
      {!open ? (
        <button type="button" className={btn.secondary} onClick={() => setOpen(true)}>
          Nueva tarjeta
        </button>
      ) : (
        <div className={cardClass}>
          <h2 className="mb-3 text-lg font-bold">Nueva tarjeta</h2>
          <CardForm
            onSave={(d) => {
              add(d.front, d.back, { dayId: d.dayId, blockId: d.blockId });
              setSaved(true);
            }}
            onCancel={() => {
              setOpen(false);
              setSaved(false);
            }}
          />
          <p className="mt-2 text-sm text-muted" aria-live="polite">
            {saved ? 'Tarjeta guardada. Puedes escribir otra.' : ''}
          </p>
        </div>
      )}
    </div>
  );
}

function linkText(card: Card): string {
  const day = card.dayId ? findDay(card.dayId) : undefined;
  const block = day?.blocks.find((b) => b.id === card.blockId);
  return [day?.label, block && BLOCK_TYPE_LABEL[block.type]].filter(Boolean).join(' · ');
}

function CardList({ cards }: { cards: Card[] }) {
  const [filter, setFilter] = useState('');
  const [query, setQuery] = useState('');
  const visible = cards
    .filter((c) => !filter || (filter === 'none' ? !c.dayId : c.dayId === filter))
    .filter((c) => !query || `${c.front} ${c.back}`.toLowerCase().includes(query.toLowerCase()));

  return (
    <div className="mt-8">
      <h2 className="text-lg font-bold">Todas las tarjetas</h2>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <label>
          <span className="sr-only">Filtrar por día</span>
          <select className={`${input} w-full`} value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">Todos los días</option>
            <option value="none">Sin día</option>
            {PLAN.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="sr-only">Buscar tarjetas</span>
          <input
            type="search"
            className={`${input} w-full`}
            placeholder="Buscar…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
      </div>
      {visible.length === 0 && <p className="mt-3 text-muted">No hay tarjetas.</p>}
      <ul className="mt-3 space-y-2">
        {visible.map((c) => (
          <CardRow key={c.id} card={c} />
        ))}
      </ul>
    </div>
  );
}

function CardRow({ card }: { card: Card }) {
  const { update, remove } = useCardsStore();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  if (editing) {
    return (
      <li className={cardClass}>
        <CardForm
          initial={card}
          onSave={(d) => {
            update(card.id, d);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    );
  }

  return (
    <li className={cardClass}>
      <p className="whitespace-pre-wrap font-bold">{card.front}</p>
      <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-muted">{card.back}</p>
      <p className="mt-2 text-xs text-muted">
        {[linkText(card), `próxima: ${formatDateShort(card.due)}`].filter(Boolean).join(' · ')}
      </p>
      <div className="mt-2 flex gap-2">
        <button type="button" className={btn.small} onClick={() => setEditing(true)}>
          Editar
        </button>
        {confirming ? (
          <>
            <button type="button" className={`${btn.small} border-proyecto text-proyecto`} onClick={() => remove(card.id)}>
              Sí, borrar
            </button>
            <button type="button" className={btn.small} onClick={() => setConfirming(false)}>
              No
            </button>
          </>
        ) : (
          <button type="button" className={btn.small} onClick={() => setConfirming(true)}>
            Borrar
          </button>
        )}
      </div>
    </li>
  );
}

function AnkiTools({ cards }: { cards: Card[] }) {
  const importMany = useCardsStore((s) => s.importMany);
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');

  return (
    <div className="mt-8">
      <h2 className="text-lg font-bold">Anki</h2>
      <p className="mt-1 text-sm text-muted">
        CSV compatible con Anki y AnkiDroid (Importar archivo → texto separado por comas).
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          className={btn.secondary}
          disabled={cards.length === 0}
          onClick={() => downloadText('tarjetas-gestor-estudio.csv', cardsToCsv(cards), 'text/csv')}
        >
          Exportar CSV
        </button>
        <button type="button" className={btn.secondary} onClick={() => fileRef.current?.click()}>
          Importar CSV
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          className="sr-only"
          aria-label="Archivo CSV para importar"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const parsed = csvToCards(await file.text());
            const added = importMany(parsed);
            setMessage(
              parsed.length === 0
                ? 'No encontré tarjetas en ese archivo.'
                : `Importé ${added} tarjeta${added === 1 ? '' : 's'}${
                    added < parsed.length ? ` (${parsed.length - added} ya existían)` : ''
                  }.`,
            );
            e.target.value = '';
          }}
        />
      </div>
      <p className="mt-2 text-sm" aria-live="polite">
        {message}
      </p>
    </div>
  );
}
