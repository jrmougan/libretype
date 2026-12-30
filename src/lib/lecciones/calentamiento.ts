/**
 * El calentamiento: unas 20-30 pulsaciones para que los dedos conozcan las teclas
 * nuevas antes de encontrárselas en un texto.
 *
 * Cada tecla nueva se alterna con la de reposo de su dedo («ded», «lol»), que es el
 * gesto que hay que aprender: salir y volver. Después, las nuevas entre sí. No es
 * vocabulario y por eso no se guarda, no cuenta para el dominio ni se mide.
 *
 * Dos cosas que no son un descuido:
 *
 * - **Nunca hay un acento suelto.** Es el hallazgo 2 de los spikes: `´` y un espacio
 *   dan un carácter u otro según la plataforma. Las tildes se practican con su vocal.
 * - **Los signos que van por parejas salen abriendo y cerrando** («¿ñ?»): ni en un
 *   ejercicio de dedos se enseña a escribirlos al revés.
 *
 * Función pura y determinista: misma lección y misma semilla, mismo texto.
 */
import { buildIndex, type KeyStep, type Layout } from '../keyboard/layouts';
import { catalogo as catalogoApp, type Catalogo } from './catalogo';
import { barajar, azar } from './generador';
import { claseDe, teclaDeReposo } from './tecnica';

/** Por encima, deja de ser un calentamiento. */
const MAX_PULSACIONES = 30;
/** Con más teclas que estas no caben dos veces todas: se reparten entre los intentos. */
const MAX_TECLAS = 8;

const CIERRE: ReadonlyMap<string, string> = new Map([['¿', '?'], ['¡', '!'], ['(', ')']]);
const CIERRES = new Set(CIERRE.values());

const esMayuscula = (ch: string): boolean => ch !== ch.toLowerCase();

/** Lo que cuesta escribirlo: una tilde son dos pulsaciones, y Mayús o AltGr, una más. */
export function pulsacionesDe(texto: string, layout: Layout): number {
  const indice = buildIndex(layout);
  return [...texto].reduce((n, ch) => (
    n + (indice.get(ch) ?? []).reduce((m, p) => m + 1 + Number(p.shift || p.altgr), 0)
  ), 0);
}

/** Cada una con la siguiente, en círculo: así todas salen dos veces y con dos vecinas. */
const enCirculo = (chars: readonly string[]): string[] =>
  chars.map((ch, i) => ch + chars[(i + 1) % chars.length]);

/** De cada mano, alternando: la Mayús que se mantiene cambia en cada letra. */
function alternarManos(pasos: readonly [string, KeyStep][]): string[] {
  const izq = pasos.filter(([, p]) => p.finger.startsWith('l-')).map(([ch]) => ch);
  const der = pasos.filter(([, p]) => !p.finger.startsWith('l-')).map(([ch]) => ch);
  return izq.flatMap((ch, i) => (der[i] === undefined ? [ch] : [ch, der[i]]));
}

export function generarCalentamiento(
  id: string,
  semilla: number,
  layout: Layout,
  catalogo: Catalogo = catalogoApp,
): string {
  const leccion = catalogo.leccion(id);
  if (!leccion) return '';
  const r = azar(semilla);
  const indice = buildIndex(layout);
  const permitidas = catalogo.alfabetoHasta(id);
  const nuevas = [...leccion.nuevas].filter((ch) => indice.has(ch));
  const simples = nuevas.filter((ch) => indice.get(ch)!.length === 1);
  const compuestas = nuevas.filter((ch) => indice.get(ch)!.length > 1);

  /** La tecla de reposo de su dedo, si ya se ha enseñado; si no, nada. */
  const reposo = (ch: string): string => {
    const base = teclaDeReposo(indice.get(ch)![0].finger, layout)?.base ?? '';
    return permitidas.has(base) ? base : '';
  };

  const palabras: string[] = [];
  /** Añade lo opcional solo mientras quepa. */
  const siCabe = (extra: readonly string[]): void => {
    for (const p of extra) {
      if (pulsacionesDe([...palabras, p].join(' '), layout) <= MAX_PULSACIONES) palabras.push(p);
    }
  };

  const mayusculas = simples.filter(esMayuscula);
  if (mayusculas.length > MAX_TECLAS) {
    // La minúscula delante: la misma tecla, y lo único que cambia es la otra mano.
    const elegidas = alternarManos(
      barajar([...mayusculas], r).map((ch) => [ch, indice.get(ch)![0]]),
    );
    siCabe(elegidas.slice(0, 6).map((ch) => ch.toLowerCase() + ch));
    return palabras.join(' ');
  }

  if (simples.length > 0 && simples.every((ch) => reposo(ch) === ch)) {
    // La fila de reposo: por parejas de dedos simétricos, empezando por los índices,
    // que son los que se encuentran a tientas. Aquí el orden no se baraja.
    for (const clase of ['index', 'middle', 'ring', 'pinky']) {
      const pareja = simples.filter((ch) => claseDe(indice.get(ch)![0].finger) === clase);
      if (pareja.length === 2) palabras.push(pareja[0] + pareja[1] + pareja[0], pareja[1] + pareja[0] + pareja[1]);
      else palabras.push(...pareja.map((ch) => ch + ch));
    }
    return palabras.join(' ');
  }

  if (simples.length > MAX_TECLAS) {
    // Las diez cifras: cada una una vez, saliendo de su sitio.
    return barajar([...simples], r).map((ch) => reposo(ch) + ch).join(' ');
  }

  const orden = barajar(simples.filter((ch) => !CIERRES.has(ch)), r);
  const conPareja = orden.some((ch) => CIERRE.has(ch));
  const ida = orden.map((ch) => {
    const cierre = CIERRE.get(ch);
    if (cierre !== undefined && simples.includes(cierre)) return ch + (reposo(ch) || reposo(cierre)) + cierre;
    // Entre dos signos iguales la tecla de reposo, y así sale dos veces de una vez.
    return conPareja ? ch + reposo(ch) + ch : (reposo(ch) + ch + reposo(ch)) || ch;
  });
  if (conPareja) {
    palabras.push(...ida, ...ida.filter((_, i) => CIERRE.has(orden[i])));
  } else if (orden.length <= 2) {
    palabras.push(...ida.flatMap((p) => [p, p]));
    const [a, b] = orden;
    if (b !== undefined) siCabe([a + b + a, b + a + b]);
  } else {
    // Entre sí, en círculo: con la palabra de ida, cada una sale tres veces.
    palabras.push(...ida);
    const entreSi = enCirculo(orden);
    const conMod = orden.some((ch) => indice.get(ch)!.some((p) => p.shift || p.altgr));
    // Con Mayús o AltGr de por medio, encadenar signos es otra dificultad: se repite.
    if (conMod) palabras.push(...ida);
    else palabras.push(...entreSi);
  }

  if (compuestas.length === 1) palabras.push(compuestas[0] + compuestas[0]);
  else if (compuestas.length > 1) palabras.push(...enCirculo(barajar([...compuestas], r)));
  return palabras.join(' ');
}
