/**
 * Qué teclas costaron en este intento, para decírselo al terminar.
 *
 * «Precisión: 86%» no le dice a nadie qué hacer a continuación; «las que más
 * costaron: la tilde y la P» sí. Va aparte del dominio (`keyboard/dominio.ts`)
 * porque aquel es una media que dura semanas y esto es solo el intento que
 * acaba de terminar.
 *
 * Los fallos se atribuyen a la tecla del carácter **objetivo**, igual que el
 * dominio: los spikes demostraron que no se puede saber qué tecla produjo un
 * carácter confirmado. En una vocal con tilde cuentan el acento y la vocal.
 */
import { ES_ISO, type Layout } from './keyboard/layouts';
import { charDeCodigo } from './refuerzo';

export type MapaFallos = ReadonlyMap<string, number>;

/** Apunta un intento; solo los fallos ocupan sitio. Devuelve un mapa nuevo. */
export function anotarFallo(mapa: MapaFallos, code: string, acierto: boolean): Map<string, number> {
  const m = new Map(mapa);
  if (!acierto) m.set(code, (m.get(code) ?? 0) + 1);
  return m;
}

/** Por carácter base de la tecla: es la tecla lo que se nombra, no el signo que dio. */
const NOMBRES: Record<string, string> = {
  ' ': 'el espacio',
  '´': 'la tilde (´)',
  '¨': 'la diéresis (¨)',
  ',': 'la coma',
  '.': 'el punto',
  '-': 'el guion',
  "'": 'el apóstrofo',
  '¡': 'la ¡',
  '<': 'la tecla <',
};

/** Cómo se le llama a una tecla en una frase, para que se lea bien en voz alta. */
export function nombreTecla(code: string, layout: Layout = ES_ISO): string {
  const ch = charDeCodigo(code, layout);
  if (NOMBRES[ch]) return NOMBRES[ch];
  if (ch.length === 1 && ch !== ch.toUpperCase()) return `la ${ch.toUpperCase()}`;
  if (/^\d$/.test(ch)) return `el ${ch}`;
  return ch.length === 1 ? `la tecla ${ch}` : ch;
}

/**
 * Cómo se le llama al carácter que toca, para «Aquí va la A». La mayúscula se dice
 * aparte, porque en voz alta «la A» y «la a» suenan igual.
 */
export function nombreCaracter(ch: string): string {
  if (ch === '\n') return 'el Intro';
  if (NOMBRES[ch]) return NOMBRES[ch];
  if (ch.toLowerCase() !== ch.toUpperCase()) {
    return `la ${ch.toUpperCase()}${ch === ch.toLowerCase() ? '' : ' mayúscula'}`;
  }
  return /^\d$/.test(ch) ? `el ${ch}` : `el signo «${ch}»`;
}

export interface TeclaConFallos {
  code: string;
  nombre: string;
  fallos: number;
}

/** Un fallo suelto es un despiste: nombrar esa tecla diría que cuesta, y no se sabe. */
const FALLOS_PARA_NOMBRAR = 2;

/**
 * Las `n` teclas con más fallos del intento, de más a menos. Solo las que han fallado
 * más de una vez, y nunca las de `excepto`: una tecla no puede salir a la vez como la
 * que costó y como la que ya se domina.
 */
export function teclasConMasFallos(
  fallos: MapaFallos,
  n = 3,
  layout: Layout = ES_ISO,
  excepto: readonly string[] = [],
): TeclaConFallos[] {
  return [...fallos]
    .filter(([code, f]) => f >= FALLOS_PARA_NOMBRAR && !excepto.includes(code))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([code, f]) => ({ code, nombre: nombreTecla(code, layout), fallos: f }));
}

/** Con menos aciertos que esto, decir que una tecla «sale» sería adivinar. */
const ACIERTOS_PARA_ELOGIAR = 3;

/**
 * La tecla que mejor ha salido en el intento: la que menos ha fallado y, entre ellas, la
 * que más veces ha tocado. `null` si ninguna da para afirmarlo. El espacio no cuenta:
 * es la que más sale siempre, y no le dice nada a nadie.
 */
export function mejorTecla(
  aciertos: ReadonlyMap<string, number>,
  fallos: MapaFallos,
  layout: Layout = ES_ISO,
): string | null {
  const f = (code: string): number => fallos.get(code) ?? 0;
  const [mejor] = [...aciertos]
    .filter(([code, n]) => code !== 'Space' && n >= ACIERTOS_PARA_ELOGIAR && f(code) < FALLOS_PARA_NOMBRAR)
    .sort((a, b) => f(a[0]) - f(b[0]) || b[1] - a[1] || a[0].localeCompare(b[0]));
  return mejor ? nombreTecla(mejor[0], layout) : null;
}

/** «la P», «la P y la tilde (´)», «la P, la A y el espacio». */
export function enumerar(nombres: readonly string[]): string {
  if (nombres.length <= 1) return nombres.join('');
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}
