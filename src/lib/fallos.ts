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
 *
 * Pero la tecla no basta para nombrar lo que cuesta: quien falla las comillas leía «el
 * 2», y quien falla las mayúsculas, «la L y la M», y acababa practicando minúsculas. Así
 * que las letras van por tecla, las mayúsculas todas juntas y cada signo y cada cifra por
 * sí mismos (`claveDe`).
 */
import { buildIndex, ES_ISO, type Layout } from './keyboard/layouts';
import { nombreSigno } from './lecciones/teclas-nuevas';
import { charDeCodigo } from './refuerzo';

/** Todas las mayúsculas cuentan juntas: lo que cuesta es Mayús con la otra mano. */
export const MAYUSCULAS = 'Mayusculas';

/** La diéresis, que es Mayús y la tecla de la tilde: por teclas se leía «la tilde y la U». */
const DIERESIS = 'ü';

/**
 * Con qué se cuenta un fallo: el `code` de la tecla en minúsculas y espacio,
 * `MAYUSCULAS`, o el propio carácter si es un signo, una cifra o la ü.
 */
export function claveDe(caracter: string, code: string): string {
  if (/\p{Lu}/u.test(caracter)) return MAYUSCULAS;
  if (caracter === DIERESIS) return DIERESIS;
  return caracter === ' ' || /\p{Ll}/u.test(caracter) ? code : caracter;
}

/** Las claves de lo que estrena una lección. De una vocal con tilde, solo el acento. */
export function clavesDe(caracteres: string, layout: Layout = ES_ISO): Set<string> {
  const indice = buildIndex(layout);
  return new Set([...caracteres].flatMap((ch) => {
    const paso = indice.get(ch)?.[0];
    return paso ? [claveDe(ch, paso.code)] : [];
  }));
}

/** ¿La clave es una tecla (una letra, la tilde, el espacio)? Lo demás no se llama así. */
export const esTecla = (clave: string): boolean => clave !== MAYUSCULAS && [...clave].length > 1;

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

/** Abrir y cerrar no llevan artículo: «Practicar abrir interrogación». */
const ARTICULOS: Record<string, string> = {
  '.': 'el', ',': 'la', ':': 'los', ';': 'el', '"': 'las', '-': 'el', '/': 'la', '@': 'la', '€': 'el', '%': 'el',
};

/** Cómo se le llama a lo que ha costado, sea una tecla, un signo o las mayúsculas. */
export function nombreClave(clave: string, layout: Layout = ES_ISO): string {
  if (clave === MAYUSCULAS) return 'las mayúsculas';
  if (clave === DIERESIS) return NOMBRES['¨'];
  if (esTecla(clave)) return nombreTecla(clave, layout);
  const signo = nombreSigno(clave);
  if (!signo) return nombreCaracter(clave);
  return ARTICULOS[clave] ? `${ARTICULOS[clave]} ${signo}` : signo;
}

export interface TeclaConFallos {
  /** La clave con la que se cuenta (`claveDe`): el `code` si es una letra. */
  code: string;
  nombre: string;
  fallos: number;
}

/** Un fallo suelto es un despiste: nombrar esa tecla diría que cuesta, y no se sabe. */
const FALLOS_PARA_NOMBRAR = 2;

/**
 * Las `n` teclas con más fallos del intento, de más a menos. Solo las que han fallado
 * más de una vez, y nunca las de `excepto`: una tecla no puede salir a la vez como la
 * que costó y como la que ya se domina. Las de `primero` van delante: lo que estrena la
 * lección no puede quedarse sin nombrar porque otra cosa haya fallado más. En las de
 * `sinAcertar` basta un fallo: si solo salía una vez y se falló, no es un despiste.
 */
export function teclasConMasFallos(
  fallos: MapaFallos,
  n = 3,
  layout: Layout = ES_ISO,
  excepto: readonly string[] = [],
  primero: ReadonlySet<string> = new Set(),
  sinAcertar: ReadonlySet<string> = new Set(),
): TeclaConFallos[] {
  return [...fallos]
    .filter(([code, f]) => (f >= FALLOS_PARA_NOMBRAR || (f > 0 && sinAcertar.has(code))) && !excepto.includes(code))
    .sort((a, b) => Number(primero.has(b[0])) - Number(primero.has(a[0]))
      || b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([code, f]) => ({ code, nombre: nombreClave(code, layout), fallos: f }));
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
  return mejor ? nombreClave(mejor[0], layout) : null;
}

/** «la P», «la P y la tilde (´)», «la P, la A y el espacio». */
export function enumerar(nombres: readonly string[]): string {
  if (nombres.length <= 1) return nombres.join('');
  return `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
}
