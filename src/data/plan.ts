import type { Block, BlockType, ClockTime, Day, IsoDate } from './types';

/*
 * The 14 "jornadas" of the study plan, copied from the original JSON.
 * Content is kept verbatim. Changes:
 *   - stable ids (dayId, blockId, resourceId) so progress can be saved;
 *   - a readable title for each resource, deduced from its URL;
 *   - dates: the plan now starts on Monday Dec 14 instead of Friday Dec 11, so every
 *     jornada moved one study day later (Día 1 Dec 14 ... Día 15 Jan 5). These are the
 *     new "original" dates the app compares against.
 * Resource order is the study order. Do not reorder.
 */

interface RawResource {
  url: string;
  title: string;
}

interface RawBlock {
  type: BlockType;
  title: string;
  description: string;
  durationMin: number;
  breakAfterMin: number;
}

interface RawDay {
  originalDate: IsoDate;
  label: string;
  plannedStart: ClockTime;
  resources: RawResource[];
  blocks: RawBlock[];
}

const RAW_PLAN: RawDay[] = [
  {
    originalDate: '2026-12-14',
    label: 'Día 1',
    plannedStart: '09:00',
    resources: [
      { url: 'https://www.typescriptlang.org/docs/handbook/typescript-in-5-minutes.html', title: 'TypeScript para programadores de JavaScript' },
      { url: 'https://www.typescriptlang.org/docs/handbook/2/everyday-types.html', title: 'TypeScript Handbook: Everyday Types' },
      { url: 'https://www.youtube.com/watch?v=T7uaEZ3ZoZE', title: 'Curso de TypeScript (video, YouTube)' },
      { url: 'https://www.totaltypescript.com/tutorials/beginners-typescript', title: "Total TypeScript: Beginner's TypeScript" },
    ],
    blocks: [
      { type: 'teoria', title: 'TypeScript base', description: 'TS para programadores de JS, Everyday Types y curso de Sergie Code. Notas con tus palabras.', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'Total TypeScript 1–9', description: "Ejercicios 1 al 9 de Beginner's TypeScript.", durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'Repo scraping-lab', description: 'Crea crawler/, api/, web/ con strict activado.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'PR README + tarjetas', description: 'Primer PR en inglés y 5 tarjetas de repaso.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-15',
    label: 'Día 2',
    plannedStart: '09:00',
    resources: [
      { url: 'https://www.typescriptlang.org/docs/handbook/intro.html', title: 'TypeScript Handbook (introducción)' },
      { url: 'https://developer.mozilla.org/en-US/docs/Learn/JavaScript/Asynchronous/Async_await', title: 'MDN: async/await' },
    ],
    blocks: [
      { type: 'teoria', title: 'TS avanzado y async', description: 'Narrowing, Generics, async/await.', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'fetchJson<T>', description: 'Ejercicios 10–18 y tu función fetchJson<T>(url) con errores tipados.', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'http.ts en api/', description: 'Guarda fetchJson y úsalo desde un script de Node.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'unknown vs any (EN)', description: '5 líneas en inglés.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-16',
    label: 'Día 3',
    plannedStart: '09:00',
    resources: [
      { url: 'https://react.dev/learn', title: 'React: Learn (documentación oficial)' },
      { url: 'https://www.youtube.com/watch?v=6Jfk8ic3KVk', title: 'Curso de React con proyectos (video, YouTube)' },
      { url: 'https://tailwindcss.com/docs/installation', title: 'Tailwind CSS: instalación' },
    ],
    blocks: [
      { type: 'teoria', title: 'React + Tailwind', description: 'React Learn y curso de React con proyectos.', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'Lista de productos', description: 'Vite react-ts: props tipadas, filtro y renderizado condicional. Instala Tailwind.', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'Pantalla con datos', description: 'Sube la pantalla con datos de prueba tipados.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'PR con captura', description: 'PR en inglés con captura de pantalla.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-17',
    label: 'Día 4',
    plannedStart: '09:00',
    resources: [
      { url: 'https://react.dev/learn', title: 'React: Learn (documentación oficial)' },
      { url: 'https://react.dev/learn/typescript', title: 'React: Using TypeScript' },
    ],
    blocks: [
      { type: 'teoria', title: 'Hooks y fetch', description: 'useState, useEffect, hooks propios y React con TypeScript.', durationMin: 90, breakAfterMin: 15 },
      { type: 'practica', title: 'Carga, error y vacío', description: 'fetch en useEffect con los tres estados y búsqueda con debounce.', durationMin: 90, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-18',
    label: 'Día 5',
    plannedStart: '09:00',
    resources: [
      { url: 'https://tanstack.com/query/latest/docs/framework/react/overview', title: 'TanStack Query: Overview' },
      { url: 'https://vitest.dev/guide/', title: 'Vitest: Guide' },
      { url: 'https://testing-library.com/docs/react-testing-library/intro/', title: 'React Testing Library: Intro' },
    ],
    blocks: [
      { type: 'teoria', title: 'TanStack Query y Vitest', description: 'Resumen de TanStack Query, guía de Vitest y React Testing Library (consultas por rol y texto).', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'useQuery + 8 tests', description: 'Rehaz el fetch con useQuery y escribe 8 tests (carga, filtro, error de red, parsePrice primero en rojo).', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'npm test', description: 'Añade npm test a web/ y api/.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'useEffect en inglés', description: 'Grábate 2 minutos explicándolo.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-21',
    label: 'Día 6',
    plannedStart: '09:00',
    resources: [
      { url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview', title: 'MDN: An overview of HTTP' },
      { url: 'https://www.postgresql.org/docs/current/tutorial.html', title: 'PostgreSQL: tutorial oficial' },
      { url: 'https://pgexercises.com/', title: 'PostgreSQL Exercises' },
    ],
    blocks: [
      { type: 'teoria', title: 'HTTP y PostgreSQL', description: 'MDN HTTP y tutorial oficial de PostgreSQL, caps 1–3.', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'pgexercises', description: 'Postgres en Docker y ejercicios hasta Joins y Aggregates.', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'schema.sql', description: 'Tabla products con UNIQUE(url).', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'Cabeceras (EN)', description: 'Anota qué cabeceras envía una página real.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-22',
    label: 'Día 7',
    plannedStart: '09:00',
    resources: [
      { url: 'https://docs.apify.com/academy/scraping-basics-javascript', title: 'Apify Academy: Web scraping basics for JavaScript devs' },
      { url: 'https://crawlee.dev/js/docs/introduction', title: 'Crawlee: Introduction' },
      { url: 'https://books.toscrape.com', title: 'Books to Scrape (sitio de práctica)' },
    ],
    blocks: [
      { type: 'teoria', title: 'Scraping con Cheerio', description: 'Apify Academy: Web scraping basics for JavaScript devs, e introducción a Crawlee.', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'books.toscrape.com', description: 'Selectores CSS, extracción y paginación hasta el final.', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'Product con zod', description: 'El crawler exporta un arreglo de Product validado.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'README del crawler (EN)', description: 'Cómo se corre, en inglés.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-23',
    label: 'Día 8',
    plannedStart: '09:00',
    resources: [
      { url: 'https://playwright.dev/docs/intro', title: 'Playwright: Installation / Intro' },
      { url: 'https://docs.apify.com/academy/anti-scraping', title: 'Apify Academy: Anti-scraping protections' },
      { url: 'https://docs.apify.com/academy/anti-scraping/mitigation', title: 'Apify Academy: Anti-scraping mitigation' },
      { url: 'https://crawlee.dev/docs/quick-start', title: 'Crawlee: Quick start' },
    ],
    blocks: [
      { type: 'teoria', title: 'Playwright y bloqueos', description: 'Playwright intro y anti-scraping de Apify (proxies, huellas, límites).', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'Crawler con JS', description: 'Esperas por selector, reintentos con backoff, User-Agent configurable.', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'Migrar a Crawlee', description: 'PlaywrightCrawler siguiendo el quick start.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'Cheerio vs navegador (EN)', description: '5 líneas en inglés.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-28',
    label: 'Día 9',
    plannedStart: '09:00',
    resources: [
      { url: 'https://vitest.dev/guide/', title: 'Vitest: Guide' },
    ],
    blocks: [
      { type: 'teoria', title: 'Mocks y fixtures', description: 'Guía de Vitest sobre mocks y fixtures con HTML guardado.', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'Parser puro + 6 tests', description: 'Separa el parser del código de red; casos raros: precio ausente, título vacío, sin resultados.', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'Postgres sin duplicados', description: 'INSERT ... ON CONFLICT (url) DO UPDATE.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'PR con casos borde', description: 'PR en inglés.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-29',
    label: 'Día 10',
    plannedStart: '09:00',
    resources: [
      { url: 'https://doc.rust-lang.org/book/', title: 'The Rust Programming Language (libro)' },
      { url: 'https://doc.rust-lang.org/book/ch04-01-what-is-ownership.html', title: 'The Rust Book, cap. 4.1: What is ownership?' },
      { url: 'https://rust-book.cs.brown.edu/', title: 'The Rust Book, edición interactiva (Brown University)' },
      { url: 'https://github.com/rust-lang/rustlings', title: 'Rustlings (GitHub)' },
    ],
    blocks: [
      { type: 'teoria', title: 'Rust I: ownership', description: 'Repasa 20 min lo del día 9; luego The Rust Book caps 1–6 (cap 4 dos veces).', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'Rustlings I', description: 'Variables, funciones, ownership, structs, enums.', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'parse_price en Rust', description: 'parse_price(&str) -> Option<f64> con 3 tests.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'Mover, copiar, prestar (EN)', description: 'Explícalo en inglés.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2026-12-30',
    label: 'Día 11',
    plannedStart: '09:00',
    resources: [
      { url: 'https://doc.rust-lang.org/book/', title: 'The Rust Programming Language (libro)' },
      { url: 'https://doc.rust-lang.org/rust-by-example/', title: 'Rust by Example' },
      { url: 'https://github.com/rust-lang/rustlings', title: 'Rustlings (GitHub)' },
    ],
    blocks: [
      { type: 'teoria', title: 'Rust II: traits y errores', description: 'The Rust Book caps 7–10 y Rust by Example (Error handling).', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'Rustlings II', description: 'Hasta traits y manejo de errores, con ? y un error propio.', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'struct Product + serde', description: 'Lee un JSON exportado por el crawler.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'Option vs Result (EN)', description: 'Cuándo usar cada uno.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2027-01-03',
    label: 'Día 12',
    plannedStart: '09:00',
    resources: [
      { url: 'https://tokio.rs/tokio/tutorial', title: 'Tokio: Tutorial' },
      { url: 'https://github.com/tokio-rs/axum', title: 'Axum (GitHub)' },
      { url: 'https://www.twilio.com/en-us/blog/build-high-performance-rest-apis-rust-axum', title: 'Twilio blog: REST APIs de alto rendimiento con Rust y Axum' },
      { url: 'https://github.com/launchbadge/sqlx', title: 'SQLx (GitHub)' },
    ],
    blocks: [
      { type: 'teoria', title: 'Axum y Tokio', description: 'Conceptos de async en Tokio y ejemplos de Axum.', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'CRUD Axum + sqlx', description: 'GET y POST /products sobre Postgres con 3 tests (incluye 400 por cuerpo inválido).', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'React al endpoint real', description: 'Conecta la pantalla del día 4 a tu API.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'README de la API (EN)', description: 'Cómo levantarla.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2027-01-04',
    label: 'Días 13 y 14',
    plannedStart: '09:00',
    resources: [
      { url: 'https://docs.docker.com/get-started/', title: 'Docker: Get started' },
      { url: 'https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CWL_AnalyzeLogData_RunSampleQuery.html', title: 'AWS CloudWatch Logs Insights: consulta de ejemplo' },
      { url: 'https://github.com/skills/review-pull-requests', title: 'GitHub Skills: Review pull requests' },
      { url: 'https://docs.github.com/en/copilot/tutorials/review-ai-generated-code', title: 'GitHub Docs: revisar código generado por IA' },
      { url: 'https://developers.google.com/tech-writing/one', title: 'Google: Technical Writing One' },
      { url: 'https://docs.aws.amazon.com/lambda/latest/dg/with-sqs-example.html', title: 'AWS Lambda con Amazon SQS (tutorial)' },
      { url: 'https://docs.aws.amazon.com/AmazonECS/latest/developerguide/getting-started-fargate.html', title: 'Amazon ECS: primeros pasos con Fargate' },
      { url: 'https://developer.hashicorp.com/terraform/tutorials/aws-get-started', title: 'Terraform: Get started on AWS' },
      { url: 'https://opensearch.org/docs/2.5/quickstart/', title: 'OpenSearch 2.5: Quickstart' },
    ],
    blocks: [
      { type: 'teoria', title: 'Docker, logs, PRs e IA', description: '1 h de Docker y logs (concepto de CloudWatch Logs Insights); 1 h de revisión de PRs y de código generado por IA.', durationMin: 120, breakAfterMin: 15 },
      { type: 'practica', title: 'Compose, fallo y revisión IA', description: 'Dockerfile + docker-compose con Postgres, API y crawler; encuentra un selector roto solo con logs. Luego revisa un endpoint generado por IA con cargo test y clippy.', durationMin: 150, breakAfterMin: 45 },
      { type: 'proyecto', title: 'Logs y PR final', description: 'pino y tracing; PR final con descripción en inglés.', durationMin: 60, breakAfterMin: 0 },
      { type: 'repaso', title: 'Nube (leer) + informe', description: '30 min leyendo AWS/Terraform/OpenSearch y mini informe de fallo en inglés.', durationMin: 30, breakAfterMin: 0 },
    ],
  },
  {
    originalDate: '2027-01-05',
    label: 'Día 15',
    plannedStart: '09:00',
    resources: [
      { url: 'https://claude.ai/artifact/XhAAcp1MxKFrR8wwHyqB9e', title: 'Documento de preparación (artifact de Claude)' },
    ],
    blocks: [
      { type: 'teoria', title: 'Simulacro técnico y live coding', description: 'Preguntas técnicas del documento, grabado en audio (45 min), y 45 min de live coding: HTML a objetos tipados con un test.', durationMin: 180, breakAfterMin: 60 },
      { type: 'practica', title: 'Simulacro en inglés y demo', description: '20 min de simulacro en inglés y 5 min de demo de scraping-lab como al cliente.', durationMin: 120, breakAfterMin: 0 },
      { type: 'proyecto', title: 'Lista final', description: 'Completa la lista del documento y prepara 5 preguntas para el entrevistador.', durationMin: 60, breakAfterMin: 0 },
    ],
  },
];

/** Turns raw data into typed days with stable ids ("d01", "d01-b1", "d01-r1"). */
function buildPlan(raw: RawDay[]): Day[] {
  return raw.map((rawDay, dayIndex) => {
    const id = `d${String(dayIndex + 1).padStart(2, '0')}`;
    const blocks: Block[] = rawDay.blocks.map((b, i) => ({ ...b, id: `${id}-b${i + 1}` }));
    return {
      id,
      label: rawDay.label,
      originalDate: rawDay.originalDate,
      plannedStart: rawDay.plannedStart,
      resources: rawDay.resources.map((r, i) => ({ ...r, id: `${id}-r${i + 1}` })),
      blocks,
    };
  });
}

export const PLAN: readonly Day[] = buildPlan(RAW_PLAN);

export function findDay(dayId: string): Day | undefined {
  return PLAN.find((d) => d.id === dayId);
}

export function findBlock(dayId: string, blockId: string): { day: Day; block: Block } | undefined {
  const day = findDay(dayId);
  const block = day?.blocks.find((b) => b.id === blockId);
  return day && block ? { day, block } : undefined;
}
