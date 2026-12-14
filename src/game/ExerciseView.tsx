import { useMemo, useState } from 'react';
import { feedback } from './feedback';
import { shuffle } from './shuffle';
import type { Answer, Exercise } from './types';

/* One exercise on screen. Reports the current answer (null = nothing chosen yet). */


const option = (selected: boolean, locked: boolean) =>
  `min-h-14 w-full rounded-2xl border-2 px-4 py-3 text-left font-bold ${selected ? 'border-accent bg-accent/10' : 'border-line bg-surface'} ${locked ? 'opacity-80' : ''}`;
const chip = 'min-h-12 rounded-xl border-2 border-line bg-surface px-3 font-mono text-sm font-bold disabled:opacity-30';
const codeBox = 'overflow-x-auto whitespace-pre rounded-2xl bg-[#0d141c] p-4 font-mono text-sm leading-relaxed text-[#d8f3f1]';

interface Props {
  ex: Exercise;
  locked: boolean;
  onAnswer: (a: Answer | null) => void;
}

export function ExerciseView({ ex, locked, onAnswer }: Props) {
  switch (ex.t) {
    case 'mc':
      return <Choice ex={ex} locked={locked} onAnswer={onAnswer} />;
    case 'tf':
      return <TrueFalse ex={ex} locked={locked} onAnswer={onAnswer} />;
    case 'chips':
      return <Chips ex={ex} locked={locked} onAnswer={onAnswer} />;
    case 'match':
      return <Match ex={ex} locked={locked} onAnswer={onAnswer} />;
    case 'bug':
      return <Bug ex={ex} locked={locked} onAnswer={onAnswer} />;
    case 'order':
    case 'en':
      return <Build ex={ex} locked={locked} onAnswer={onAnswer} />;
  }
}

type P<T extends Exercise['t']> = Omit<Props, 'ex'> & { ex: Extract<Exercise, { t: T }> };

function Choice({ ex, locked, onAnswer }: P<'mc'>) {
  const [sel, setSel] = useState<number | null>(null);
  return (
    <div className="grid gap-3">
      {ex.code && <pre className={codeBox}>{ex.code}</pre>}
      {ex.opts.map((o, i) => (
        <button key={o} type="button" disabled={locked} aria-pressed={sel === i} className={option(sel === i, locked)}
          onClick={() => { setSel(i); onAnswer(i); }}>{o}</button>
      ))}
    </div>
  );
}

function TrueFalse({ ex, locked, onAnswer }: P<'tf'>) {
  const [sel, setSel] = useState<boolean | null>(null);
  return (
    <div className="grid gap-3">
      <p className="text-xl">{ex.statement}</p>
      <div className="grid grid-cols-2 gap-3">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" disabled={locked} aria-pressed={sel === v} className={option(sel === v, locked)}
            onClick={() => { setSel(v); onAnswer(v); }}>{v ? 'Verdadero' : 'Falso'}</button>
        ))}
      </div>
    </div>
  );
}

function Chips({ ex, locked, onAnswer }: P<'chips'>) {
  const opts = useMemo(() => shuffle(ex.opts), [ex]);
  const [sel, setSel] = useState<string | null>(null);
  return (
    <div className="grid gap-4">
      <pre className={codeBox}>
        {ex.code[0]}
        <span className="inline-block min-w-16 rounded-md border-b-2 border-[#ffd978] bg-white/10 px-1 text-center text-[#ffd978]">{sel ?? ' '}</span>
        {ex.code[1]}
      </pre>
      <div className="flex flex-wrap gap-2">
        {opts.map((o) => (
          <button key={o} type="button" disabled={locked} aria-pressed={sel === o} className={`${chip} ${sel === o ? 'border-accent' : ''}`}
            onClick={() => { setSel(o); onAnswer(o); }}>{o}</button>
        ))}
      </div>
    </div>
  );
}

function Match({ ex, locked, onAnswer }: P<'match'>) {
  const left = useMemo(() => shuffle(ex.pairs.map((p) => p[0])), [ex]);
  const right = useMemo(() => shuffle(ex.pairs.map((p) => p[1])), [ex]);
  const [pick, setPick] = useState<{ side: 'l' | 'r'; v: string } | null>(null);
  const [made, setMade] = useState<string[]>([]);
  const [bad, setBad] = useState<string[]>([]);
  const [missed, setMissed] = useState(false);

  const tap = (side: 'l' | 'r', v: string) => {
    if (!pick || pick.side === side) return setPick({ side, v });
    const l = side === 'l' ? v : pick.v;
    const r = side === 'r' ? v : pick.v;
    setPick(null);
    if (ex.pairs.some((p) => p[0] === l && p[1] === r)) {
      feedback.pair();
      const now = [...made, l];
      setMade(now);
      if (now.length === ex.pairs.length) onAnswer(missed ? 'missed' : 'matched');
    } else {
      feedback.miss();
      setMissed(true);
      setBad([l, r]);
      window.setTimeout(() => setBad([]), 450);
    }
  };
  const doneRight = new Set(made.map((l) => ex.pairs.find((p) => p[0] === l)![1]));
  const cell = (side: 'l' | 'r', v: string) => {
    const ok = side === 'l' ? made.includes(v) : doneRight.has(v);
    const sel = pick?.side === side && pick.v === v;
    return (
      <button key={v} type="button" disabled={locked || ok} aria-pressed={sel}
        className={`min-h-14 rounded-2xl border-2 px-3 py-2 text-left text-sm font-bold ${ok ? 'border-practica bg-practica-soft text-practica' : bad.includes(v) ? 'border-proyecto bg-proyecto-soft' : sel ? 'border-accent' : 'border-line bg-surface'} ${side === 'l' ? 'font-mono' : ''}`}
        onClick={() => tap(side, v)}>{v}</button>
    );
  };
  return (
    <div className="grid grid-cols-2 gap-3">
      <div className="grid content-start gap-2">{left.map((v) => cell('l', v))}</div>
      <div className="grid content-start gap-2">{right.map((v) => cell('r', v))}</div>
    </div>
  );
}

function Bug({ ex, locked, onAnswer }: P<'bug'>) {
  const [sel, setSel] = useState<number | null>(null);
  return (
    <div className="grid gap-1 rounded-2xl bg-[#0d141c] p-2">
      {ex.lines.map((l, i) => (
        <button key={i} type="button" disabled={locked} aria-pressed={sel === i}
          className={`flex min-h-11 items-center gap-3 rounded-lg px-2 text-left font-mono text-sm text-[#d8f3f1] ${sel === i ? 'bg-[#ff8f80]/25 ring-2 ring-[#ff8f80]' : ''}`}
          onClick={() => { setSel(i); onAnswer(i); }}>
          <b className="w-5 flex-none text-right text-[#6f8796]">{i + 1}</b>
          <span className="whitespace-pre">{l}</span>
        </button>
      ))}
    </div>
  );
}

function Build({ ex, locked, onAnswer }: P<'order' | 'en'>) {
  const pool = useMemo(() => shuffle(ex.t === 'en' ? [...ex.words, ...ex.extra] : ex.items).map((v, k) => ({ v, k })), [ex]);
  const [chosen, setChosen] = useState<{ v: string; k: number }[]>([]);
  const update = (next: { v: string; k: number }[]) => {
    setChosen(next);
    onAnswer(next.length ? next.map((c) => c.v) : null);
  };
  const say = () => {
    if (ex.t !== 'en') return;
    try {
      const u = new SpeechSynthesisUtterance(ex.words.join(' '));
      u.lang = 'en-US';
      u.rate = 0.9;
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    } catch {
      // Speech is optional.
    }
  };
  const isCode = ex.t === 'order' && ex.items.some((i) => /[;{}()=]/.test(i));
  return (
    <div className="grid gap-4">
      {ex.t === 'en' && (
        <div className="flex items-center gap-3">
          <button type="button" className="min-h-11 rounded-xl border border-line bg-surface px-3 font-bold" onClick={say} aria-label="Escuchar la frase en inglés">Escuchar</button>
          <span className="text-lg">{ex.es}</span>
        </div>
      )}
      <div className={`grid min-h-16 content-start gap-2 rounded-2xl border-2 border-dashed border-line p-2 ${ex.t === 'en' ? 'flex flex-wrap' : ''}`} aria-label="Tu respuesta">
        {chosen.map((c, i) => (
          <button key={c.k} type="button" disabled={locked} className={`${chip} text-left ${isCode ? 'whitespace-pre' : ''} ${ex.t === 'order' && !isCode ? 'font-sans' : ''}`}
            onClick={() => update(chosen.filter((_, j) => j !== i))}>{c.v}</button>
        ))}
      </div>
      <div className={ex.t === 'en' ? 'flex flex-wrap gap-2' : 'grid gap-2'}>
        {pool.map((c) => {
          const used = chosen.some((x) => x.k === c.k);
          return (
            <button key={c.k} type="button" disabled={locked || used} className={`${chip} text-left ${isCode ? 'whitespace-pre' : ''} ${ex.t === 'order' && !isCode ? 'font-sans' : ''}`}
              onClick={() => update([...chosen, c])}>{c.v}</button>
          );
        })}
      </div>
    </div>
  );
}
