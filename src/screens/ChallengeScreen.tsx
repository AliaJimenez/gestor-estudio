import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { btn } from '../components/ui';
import { contentOf } from '../game/content';
import { shuffle } from '../game/shuffle';
import { feedback } from '../game/feedback';
import { CHALLENGE_XP, parsonsRight } from '../game/grade';
import { stepKey } from '../game/progress';
import { runChallenge, type TestResult } from '../game/runner';
import type { CodeChallenge, ParsonsChallenge } from '../game/types';
import { useGameStore } from '../store/gameStore';

/* The practice challenge of a unit, Codédex style: a retro terminal, a mission and tests in green or red. */

/** Mission text with `code` in backticks. */
function Mission({ text }: { text: string }) {
  return (
    <p>
      {text.split(/(`[^`]+`)/).map((part, i) =>
        part.startsWith('`') ? <code key={i} className="rounded bg-white/10 px-1 font-mono text-[#ffd978]">{part.slice(1, -1)}</code> : part,
      )}
    </p>
  );
}

export function ChallengeScreen() {
  const { unitId = '' } = useParams();
  const c = contentOf(unitId);
  if (!c) {
    return (
      <div className="grid gap-4">
        <p>No encontré ese reto.</p>
        <Link to="/jugar" className={btn.link}>Volver a Jugar</Link>
      </div>
    );
  }
  const ch = c.lessons.challenge;
  return (
    <section className="-mx-4 grid min-h-[85dvh] content-start gap-4 bg-[#0d141c] px-4 py-4 text-[#d8f3f1] md:mx-0 md:rounded-3xl md:p-6">
      <div className="flex items-center justify-between">
        <Link to="/jugar" className="grid size-11 place-items-center rounded-xl text-lg font-bold" aria-label="Salir del reto">✕</Link>
        <span className="rounded-full bg-[#16212c] px-3 py-1 text-sm font-bold text-[#ffd978]">+{CHALLENGE_XP} XP</span>
      </div>
      <h1 className="font-display text-2xl font-bold text-white">{ch.title}</h1>
      <div className="rounded-2xl border-2 border-[#24384a] bg-[#16212c] p-4">
        <strong className="block font-mono text-sm uppercase tracking-wide text-[#ffd978]">Misión</strong>
        <Mission text={ch.story} />
      </div>
      {ch.kind === 'code' ? <CodeArena unitId={c.unit.id} ch={ch} /> : <ParsonsArena unitId={c.unit.id} ch={ch} />}
    </section>
  );
}

function useWin(unitId: string) {
  const finish = useGameStore((s) => s.finish);
  const navigate = useNavigate();
  const key = stepKey(unitId, 'challenge', 'reto');
  // Decided when the challenge opens, so winning now does not count as "already done".
  const [wasDone] = useState(() => Boolean(useGameStore.getState().done[key]));
  const win = () => {
    feedback.win();
    finish(key, CHALLENGE_XP);
  };
  const banner = () => (
    <div className="grid gap-3 rounded-2xl border-2 border-[#5fe0b6] bg-[#5fe0b6]/10 p-4">
      <h2 className="font-display text-xl font-bold text-[#5fe0b6]">Reto superado</h2>
      <p>{wasDone ? 'Ya lo habías superado: buena práctica.' : `+${CHALLENGE_XP} XP. Unidad terminada.`}</p>
      <button type="button" className={btn.primary} onClick={() => navigate('/jugar')}>Volver al camino</button>
    </div>
  );
  return { win, banner };
}

function CodeArena({ unitId, ch }: { unitId: string; ch: CodeChallenge }) {
  const [code, setCode] = useState(ch.starter);
  const [out, setOut] = useState('');
  const [results, setResults] = useState<TestResult[] | null>(null);
  const [fails, setFails] = useState(0);
  const [running, setRunning] = useState(false);
  const [won, setWon] = useState(false);
  const { win, banner } = useWin(unitId);
  const names = [...ch.tests.map((t) => t.name), ...(ch.rules ?? []).map((r) => r.name)];
  const lines = code.split('\n').length;

  const run = async () => {
    setRunning(true);
    setOut('Ejecutando…');
    const outcome = await runChallenge(ch, code);
    setRunning(false);
    if (outcome.syntax) {
      setOut(`Error de sintaxis: ${outcome.syntax}`);
      setResults(null);
      setFails(fails + 1);
      feedback.miss();
      return;
    }
    setResults(outcome.results);
    const passed = outcome.results.filter((r) => r === true).length;
    if (passed === outcome.results.length) {
      setOut('Todos los tests en verde.');
      if (!won) win();
      setWon(true);
    } else {
      feedback.miss();
      setFails(fails + 1);
      setOut(`${passed} de ${outcome.results.length} tests en verde. Revisa los que están en rojo.`);
    }
  };

  return (
    <>
      <div className="flex overflow-hidden rounded-2xl border-2 border-[#24384a] bg-[#0a1016]">
        <div className="select-none whitespace-pre bg-[#101922] px-2 py-3 text-right font-mono text-sm leading-6 text-[#6f8796]" aria-hidden="true">
          {Array.from({ length: lines }, (_, i) => i + 1).join('\n')}
        </div>
        <textarea value={code} onChange={(e) => setCode(e.target.value)} spellCheck={false} autoCapitalize="off" autoComplete="off" autoCorrect="off"
          aria-label="Editor de código TypeScript" rows={Math.max(8, lines + 1)} wrap="off"
          className="min-h-48 flex-1 resize-y overflow-x-auto whitespace-pre bg-transparent p-3 font-mono text-sm leading-6 text-[#d8f3f1] outline-none"
          onKeyDown={(e) => {
            if (e.key === 'Tab') {
              e.preventDefault();
              const t = e.currentTarget;
              t.setRangeText('  ', t.selectionStart, t.selectionEnd, 'end');
              setCode(t.value);
            }
          }} />
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={running} onClick={run} className="min-h-12 flex-1 rounded-xl bg-[#5fe0b6] font-bold text-[#0b1a1c] disabled:opacity-60">Ejecutar</button>
        <button type="button" className="min-h-12 rounded-xl border-2 border-[#24384a] px-4 font-bold"
          onClick={() => (fails >= 2 ? (setCode(ch.solution), setOut('Solución cargada. Léela, entiéndela y ejecútala.')) : setOut(`Pista: ${ch.hint}`))}>
          {fails >= 2 ? 'Ver solución' : 'Pista'}
        </button>
      </div>
      <p className="min-h-6 font-mono text-sm text-[#ffd978]" aria-live="polite">{out}</p>
      <ul className="grid gap-2" aria-label="Tests">
        {names.map((n, i) => {
          const r = results?.[i];
          return (
            <li key={n} className={`flex gap-3 rounded-xl border-2 p-3 text-sm ${r === true ? 'border-[#5fe0b6]' : r ? 'border-[#ff8f80]' : 'border-[#24384a]'}`}>
              <span className={`mt-0.5 size-4 flex-none rounded-full ${r === true ? 'bg-[#5fe0b6]' : r ? 'bg-[#ff8f80]' : 'bg-[#24384a]'}`} aria-hidden="true" />
              <span className="min-w-0">
                <span className="block font-mono">{n}</span>
                {r && r !== true && <small className="block text-[#ff8f80]">{r}</small>}
                <span className="sr-only">{r === true ? 'en verde' : r ? 'en rojo' : 'sin ejecutar'}</span>
              </span>
            </li>
          );
        })}
      </ul>
      {won && banner()}
    </>
  );
}

function ParsonsArena({ unitId, ch }: { unitId: string; ch: ParsonsChallenge }) {
  const pool = useMemo(() => shuffle([...ch.lines, ...ch.distractors]).map((v, k) => ({ v, k })), [ch]);
  const [chosen, setChosen] = useState<{ v: string; k: number }[]>([]);
  const [verdict, setVerdict] = useState<'ok' | 'bad' | null>(null);
  const [fails, setFails] = useState(0);
  const [hint, setHint] = useState(false);
  const { win, banner } = useWin(unitId);

  const check = () => {
    if (parsonsRight(ch, chosen.map((c) => c.v))) {
      if (verdict !== 'ok') win();
      setVerdict('ok');
    } else {
      feedback.miss();
      setVerdict('bad');
      setFails(fails + 1);
    }
  };
  /** The right lines in order, each taken once from the pool (some lines repeat, like a closing brace). */
  const solution = () => {
    const used = new Set<number>();
    return ch.lines.map((v) => {
      const p = pool.find((x) => x.v === v && !used.has(x.k))!;
      used.add(p.k);
      return p;
    });
  };
  const lineCls = 'min-h-11 w-full whitespace-pre rounded-lg px-3 py-2 text-left font-mono text-sm';

  return (
    <>
      <p className="text-sm text-[#6f8796]">Toca las líneas en orden ({ch.lines.length} líneas). Sobran {ch.distractors.length}. Toca una línea elegida para quitarla.</p>
      <ol className="grid min-h-24 content-start gap-1 rounded-2xl border-2 border-dashed border-[#24384a] bg-[#0a1016] p-2" aria-label="Tu código">
        {chosen.map((c, i) => (
          <li key={c.k}>
            <button type="button" disabled={verdict === 'ok'} className={`${lineCls} bg-[#16212c]`} onClick={() => { setChosen(chosen.filter((_, j) => j !== i)); setVerdict(null); }}>
              {c.v}
            </button>
          </li>
        ))}
      </ol>
      <div className="grid gap-1">
        {pool.map((c) => {
          const used = chosen.some((x) => x.k === c.k);
          return (
            <button key={c.k} type="button" disabled={used || verdict === 'ok'} className={`${lineCls} border border-[#24384a] disabled:opacity-25`}
              onClick={() => { setChosen([...chosen, c]); setVerdict(null); }}>{c.v}</button>
          );
        })}
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={check} disabled={chosen.length === 0 || verdict === 'ok'} className="min-h-12 flex-1 rounded-xl bg-[#5fe0b6] font-bold text-[#0b1a1c] disabled:opacity-60">Comprobar</button>
        <button type="button" className="min-h-12 rounded-xl border-2 border-[#24384a] px-4 font-bold"
          onClick={() => (fails >= 2 ? setChosen(solution()) : setHint(true))}>
          {fails >= 2 ? 'Ver solución' : 'Pista'}
        </button>
      </div>
      <p className="min-h-6 font-mono text-sm text-[#ffd978]" aria-live="polite">
        {verdict === 'bad' ? 'Todavía no: revisa el orden y si sobra alguna línea.' : hint ? `Pista: ${ch.hint}` : ''}
      </p>
      {verdict === 'ok' && banner()}
    </>
  );
}
