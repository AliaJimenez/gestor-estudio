import type { CodeChallenge } from './types';

/*
 * Runs a code challenge: the TypeScript is turned into JavaScript (types removed, offline, with Sucrase)
 * and runs together with the tests in a separate Worker, so a mistake or an infinite loop cannot
 * freeze the page: after 2 seconds the Worker is stopped.
 */

export type TestResult = true | string;

export interface RunOutcome {
  /** Syntax error while reading the code, if any. */
  syntax?: string;
  /** One result per test, then one per source rule. */
  results: TestResult[];
}

const TIMEOUT_MS = 2000;

export function checkRules(ch: CodeChallenge, source: string): TestResult[] {
  return (ch.rules ?? []).map((r) => new RegExp(r.pattern).test(source) || r.message);
}

/** Builds the Worker script: the user's code, then each test wrapped so one failure does not stop the rest. */
export function workerScript(js: string, ch: CodeChallenge): string {
  const tests = ch.tests
    .map((t, i) => `var r${i}; try { r${i} = (function () { ${t.run} })(); } catch (e) { r${i} = 'Error: ' + (e && e.message); }`)
    .join('\n');
  return `${js}\n;${tests}\nself.postMessage([${ch.tests.map((_, i) => `r${i}`).join(',')}]);`;
}

export async function runChallenge(ch: CodeChallenge, source: string): Promise<RunOutcome> {
  let js: string;
  try {
    const { transform } = await import('sucrase');
    js = transform(source, { transforms: ['typescript'] }).code;
  } catch (e) {
    return { syntax: e instanceof Error ? e.message.replace(/\s*\(\d+:\d+\)$/, '') : String(e), results: [] };
  }
  const rules = checkRules(ch, source);
  const tests = await new Promise<TestResult[]>((resolve) => {
    const url = URL.createObjectURL(new Blob([workerScript(js, ch)], { type: 'text/javascript' }));
    const worker = new Worker(url);
    const end = (value: TestResult[]) => {
      window.clearTimeout(timer);
      worker.terminate();
      URL.revokeObjectURL(url);
      resolve(value);
    };
    const all = (msg: string) => ch.tests.map(() => msg);
    const timer = window.setTimeout(() => end(all('Tu código tardó demasiado (¿un bucle infinito?)')), TIMEOUT_MS);
    worker.onmessage = (e: MessageEvent<unknown[]>) => end(e.data.map((r) => (r === true ? true : r === false || r === undefined ? 'No pasó.' : String(r))));
    worker.onerror = (e) => {
      e.preventDefault();
      end(all(`Error: ${e.message}`));
    };
  });
  return { results: [...tests, ...rules] };
}
