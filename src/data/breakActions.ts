/**
 * Short things to do during a Pomodoro break. Deliberately nothing with the phone
 * or social media: the point of the break is to rest eyes and attention.
 */
export const BREAK_ACTIONS: readonly string[] = [
  'Levántate y estira la espalda, los hombros y el cuello.',
  'Toma un vaso de agua.',
  'Mira algo lejano por la ventana durante 20 segundos.',
  'Camina un poco por la casa.',
  'Respira lento: 4 segundos al inhalar, 6 al exhalar, cinco veces.',
  'Estira las muñecas y los dedos.',
  'Cierra los ojos un minuto y relaja la cara.',
  'Ordena tu escritorio para el siguiente enfoque.',
];

/** Picks a suggestion that changes from break to break but is stable while the break lasts. */
export function breakAction(seed: number): string {
  return BREAK_ACTIONS[Math.abs(seed) % BREAK_ACTIONS.length];
}
