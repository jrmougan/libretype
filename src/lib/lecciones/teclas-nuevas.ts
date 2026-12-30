/**
 * Las teclas que estrena una lección, para dibujarlas como teclas.
 *
 * No son lo mismo que sus caracteres nuevos: «áéíóú» son cinco caracteres y una sola
 * tecla por aprender, la del acento, y todas las mayúsculas son la tecla Mayús.
 */
import { buildIndex, type Finger, type Layout } from '../keyboard/layouts';
import type { Lesson } from './tipos';

export interface TeclaNueva {
  /** Lo que lleva escrito la tecla. */
  etiqueta: string;
  /** Cómo se dice: un lector de pantalla se calla un punto suelto. */
  nombre: string;
  dedo: Finger;
}

const NOMBRES: ReadonlyMap<string, string> = new Map([
  ['´', 'la tilde'], ['¨', 'la diéresis'], ['.', 'punto'], [',', 'coma'],
  ['¿', 'abrir interrogación'], ['?', 'cerrar interrogación'],
  ['¡', 'abrir exclamación'], ['!', 'cerrar exclamación'],
  [':', 'dos puntos'], [';', 'punto y coma'], ['"', 'comillas'],
  ['(', 'abrir paréntesis'], [')', 'cerrar paréntesis'],
  ['-', 'guion'], ['/', 'barra'], ['@', 'arroba'], ['€', 'euro'], ['%', 'tanto por ciento'],
]);

/** Cómo se dice un signo suelto; `undefined` si es una letra o una cifra. */
export const nombreSigno = (ch: string): string | undefined => NOMBRES.get(ch);

export function teclasNuevas(leccion: Lesson, layout: Layout): TeclaNueva[] {
  const indice = buildIndex(layout);
  const teclas = new Map<string, TeclaNueva>();
  for (const ch of leccion.nuevas) {
    const paso = indice.get(ch)?.[0];
    if (!paso) continue;
    const mayuscula = ch !== ch.toLowerCase();
    const etiqueta = mayuscula ? 'Mayús' : paso.char.toUpperCase();
    if (teclas.has(etiqueta)) continue;
    teclas.set(etiqueta, {
      etiqueta,
      nombre: NOMBRES.get(etiqueta) ?? etiqueta,
      dedo: mayuscula ? 'l-pinky' : paso.finger,
    });
  }
  return [...teclas.values()];
}
