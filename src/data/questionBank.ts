/** Interview practice questions. The user can edit, add and delete them; these are the defaults. */

export type QuestionCategory = 'tecnica' | 'comportamiento' | 'ingles';

export interface Question {
  id: string;
  category: QuestionCategory;
  text: string;
}

export const CATEGORY_LABEL: Readonly<Record<QuestionCategory, string>> = {
  tecnica: 'Técnicas',
  comportamiento: 'Comportamiento',
  ingles: 'Inglés',
};

const tecnicas: string[] = [
  // React
  '¿Qué hace useEffect y qué pasa si olvidas una dependencia en su arreglo?',
  '¿Por qué React necesita la prop key en las listas y qué problema causa usar el índice?',
  '¿Cuál es la diferencia entre estado y props? ¿Cuándo subirías el estado a un componente padre?',
  '¿Cómo manejas los estados de carga, error y vacío al pedir datos? ¿Qué te aporta TanStack Query?',
  // TypeScript
  '¿Qué diferencia hay entre unknown y any? ¿Cuándo usarías cada uno?',
  'Explica los genéricos de TypeScript con un ejemplo como fetchJson<T>(url).',
  '¿Qué es el narrowing en TypeScript y qué formas conoces de hacerlo?',
  // HTTP
  '¿Qué pasa desde que escribes una URL en el navegador hasta que ves la página?',
  'Explica los códigos 401, 403, 404, 429 y 500. ¿Cómo debería reaccionar un crawler ante cada uno?',
  '¿Qué cabeceras HTTP revisas al hacer scraping y por qué (User-Agent, cookies, caché)?',
  // SQL
  '¿Qué diferencia hay entre INNER JOIN y LEFT JOIN? Pon un ejemplo con productos y categorías.',
  '¿Cómo evitas productos duplicados al guardar? Explica UNIQUE e INSERT ... ON CONFLICT.',
  '¿Qué es un índice en una base de datos y cuándo puede empeorar el rendimiento?',
  // Scraping
  '¿Cuándo usarías Cheerio y cuándo un navegador como Playwright para hacer scraping?',
  '¿Cómo diseñarías reintentos con backoff y límites de velocidad para no saturar ni ser bloqueada por un sitio?',
  'Un selector dejó de funcionar en producción. ¿Cómo lo detectas y cómo lo arreglas?',
  // Rust
  'Explica ownership y borrowing en Rust: ¿qué significa mover, copiar y prestar un valor?',
  '¿Cuándo usas Option y cuándo Result en Rust? ¿Qué hace el operador ?',
  // Debugging and PRs
  'Un test falla solo a veces. ¿Cómo investigas un test inestable (flaky)?',
  '¿Qué incluye una buena descripción de PR y qué revisas en un PR ajeno, incluido código generado por IA?',
];

const comportamiento: string[] = [
  'Háblame de ti y de por qué te interesa este puesto.',
  'Cuéntame de un proyecto del que estés orgullosa y cuál fue exactamente tu aporte.',
  'Cuéntame de un error que cometiste en el trabajo, cómo lo resolviste y qué aprendiste.',
  'Describe un desacuerdo técnico con un compañero. ¿Cómo lo resolvieron?',
  '¿Cómo aprendes una tecnología nueva rápido? Usa como ejemplo tu paso de C#/.NET a TypeScript y Rust.',
  'Cuéntame de una vez que tuviste que entregar con muy poco tiempo. ¿Qué priorizaste y qué dejaste fuera?',
  '¿Cómo das y recibes feedback en una revisión de código?',
  'Cuéntame de una vez que tuviste que trabajar con requisitos poco claros. ¿Qué hiciste?',
];

const ingles: string[] = [
  'Tell me about yourself in two minutes.',
  'Walk me through a web scraper you built. What was the hardest part?',
  'How would you explain the difference between a REST API and a web page to a non-technical client?',
  'Describe a bug you fixed recently. How did you find the root cause?',
  'Why are you moving from C#/.NET to TypeScript and Rust?',
  'How do you write a good pull request description?',
  'What would you do if a website you scrape starts blocking your crawler?',
  'Where do you see yourself in two years?',
];

const build = (category: QuestionCategory, prefix: string, texts: string[]): Question[] =>
  texts.map((text, i) => ({ id: `${prefix}-${String(i + 1).padStart(2, '0')}`, category, text }));

export const DEFAULT_QUESTIONS: readonly Question[] = [
  ...build('tecnica', 'tec', tecnicas),
  ...build('comportamiento', 'com', comportamiento),
  ...build('ingles', 'eng', ingles),
];
