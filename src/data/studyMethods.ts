import type { BlockType } from './types';

/** Concrete steps shown under "Cómo estudiarlo", one list per block type. */
export const STUDY_METHODS: Readonly<Record<BlockType, readonly string[]>> = {
  teoria: [
    'Dedica 5 min a un vistazo previo: títulos y ejemplos, sin leer todo.',
    'Escribe 3 preguntas que quieres que el recurso responda.',
    'Estudia los recursos en el orden indicado, pausando para anotar con tus propias palabras (método Cornell).',
    'Cierra la pestaña y escribe de memoria lo que entendiste (recuerdo activo).',
    'Explícalo en voz alta como a otra persona (técnica Feynman) y marca lo que no pudiste explicar.',
    'Crea de 3 a 5 tarjetas.',
  ],
  practica: [
    'Lee el enunciado y escribe tu plan en 3 líneas.',
    'Escribe el código desde cero, sin copiar y pegar.',
    'Si te atascas, espera 10 minutos antes de buscar la solución, y anota el error.',
    'Cuando funcione, léelo como si lo revisaras en un PR.',
    'Rehaz de memoria el ejercicio más difícil.',
    'Registra los errores en la bitácora de errores.',
  ],
  proyecto: [
    'Define el cambio de hoy en una frase.',
    'Escribe primero el test que falla.',
    'Implementa lo mínimo para que pase.',
    'Haz un commit pequeño con mensaje en inglés.',
    'Abre un PR con descripción en inglés: qué cambia, por qué, cómo probarlo, riesgos.',
  ],
  repaso: [
    'Responde de memoria las tarjetas del día.',
    'Escribe un resumen de lo aprendido en inglés (5 líneas).',
    'Completa la bitácora.',
    'Deja anotado lo que hay que reforzar mañana.',
  ],
};

/** Reminder shown with practice blocks. */
export const INTERLEAVE_TIP =
  'Intercalar: si la práctica se vuelve repetitiva, mezcla un ejercicio del día anterior.';
