/**
 * Con qué dedo y con qué gesto se pulsa cada tecla, dicho en una frase.
 *
 * Todo se **deduce de la distribución** (`layouts.ts`): el dedo, la tecla de reposo de
 * ese dedo y, comparando las dos posiciones, si sube, baja o va hacia un lado. No hay
 * tabla escrita a mano: con otra distribución, o si se corrige un dedo, las frases
 * cambian solas y no pueden contradecir al teclado que se dibuja al lado.
 */
import { enumerar, nombreCaracter, nombreTecla } from '../fallos';
import { buildIndex, FINGER_NAMES, type Finger, type KeyDef, type KeyStep, type Layout }
  from '../keyboard/layouts';
import { modificadorDe } from '../keyboard/pista';
import { nombreSigno, teclasNuevas } from './teclas-nuevas';
import type { Lesson } from './tipos';

/** Más frases que estas no se leen, y con la letra al 200% tampoco caben. */
export const MAX_GESTOS = 5;

export interface Tecnica {
  /** «Teclas nuevas: E y O». */
  titulo: string;
  /** Una frase por tecla o por grupo de teclas; nunca más de `MAX_GESTOS`. */
  gestos: string[];
  /** Las teclas nuevas, por `code`. */
  teclas: ReadonlySet<string>;
  /** Las que hay que mantener a la vez (Mayús, AltGr), por `code`. */
  modificadores: ReadonlySet<string>;
}

const mayuscula = (frase: string): string => frase[0].toUpperCase() + frase.slice(1);
const esLetra = (ch: string): boolean => ch.toLowerCase() !== ch.toUpperCase();
const esMayuscula = (ch: string): boolean => esLetra(ch) && ch !== ch.toLowerCase();

/** La tecla en la que descansa ese dedo. Los pulgares no tienen. */
export const teclaDeReposo = (dedo: Finger, layout: Layout): KeyDef | undefined =>
  layout.rows.flat().find((k) => k.home && k.finger === dedo);

interface Movimiento {
  /** Filas que se aleja del reposo: positivo hacia arriba. */
  filas: number;
  lado: '' | 'derecha' | 'izquierda';
  reposo: KeyDef;
}

/** Cómo llega ese dedo a esa tecla desde su sitio; `null` si ya está en él. */
function movimientoHasta(code: string, dedo: Finger, layout: Layout): Movimiento | null {
  const reposo = teclaDeReposo(dedo, layout);
  if (!reposo || reposo.code === code) return null;
  const filaDe = (c: string): number => layout.rows.findIndex((f) => f.some((k) => k.code === c));
  const fila = filaDe(code);

  // Los índices llevan dos columnas y los meñiques, varias. La que cae en línea con el
  // reposo es la de fuera en el índice y la de dentro en el meñique: solo si es otra
  // hace falta decir hacia qué lado.
  const suyas = layout.rows[fila].filter((k) => k.finger === dedo && k.base !== undefined);
  const enLinea = dedo.startsWith('l-') === dedo.endsWith('index') ? suyas[0] : suyas[suyas.length - 1];
  const desvio = suyas.findIndex((k) => k.code === code) - suyas.indexOf(enLinea);
  return {
    filas: filaDe(reposo.code) - fila,
    lado: desvio > 0 ? 'derecha' : desvio < 0 ? 'izquierda' : '',
    reposo,
  };
}

const NUMERO = ['', '', 'dos', 'tres', 'cuatro'];

/** «sube dos filas hacia la derecha», «baja», «va hacia la derecha». */
function verbo({ filas, lado }: Movimiento, plural = false): string {
  const n = plural ? 'n' : '';
  const accion = filas === 0 ? `va${n}` : filas > 0 ? `sube${n}` : `baja${n}`;
  const cuantas = Math.abs(filas) > 1 ? ` ${NUMERO[Math.abs(filas)]} filas` : '';
  return accion + cuantas + (lado ? ` hacia la ${lado}` : '');
}

/** «la E», «el 1», «la tilde», «abrir interrogación». */
function nombreDe(ch: string): string {
  // La letra, la cifra, el punto y la coma ya tienen nombre corriente. Los demás van con
  // su nombre, que es lo que oye un lector de pantalla, y con el signo, que es lo que
  // busca en el teclado quien no se sabe el nombre.
  const signo = nombreSigno(ch);
  const nombre = nombreCaracter(ch);
  return signo && nombre.includes(ch) && !'´¨'.includes(ch) ? `${signo} «${ch}»` : nombre.replace(/ \(.*\)$/, '');
}

/** «Mayús derecha» o «AltGr (pulgar derecho)». */
function nombreModificador(paso: KeyStep): string {
  const mod = modificadorDe(paso)!;
  if (!paso.shift) return `${mod.rotulo} (${mod.nombreDedo})`;
  return `${mod.rotulo} ${mod.code === 'ShiftRight' ? 'derecha' : 'izquierda'}`;
}

/** El gesto de una sola pulsación. */
function gestoDePaso(paso: KeyStep, layout: Layout): string {
  const dedo = FINGER_NAMES[paso.finger];
  const nombre = mayuscula(nombreDe(paso.char));
  const mov = movimientoHasta(paso.code, paso.finger, layout);
  const reposo = mov ? nombreTecla(mov.reposo.code, layout) : '';
  if (modificadorDe(paso)) {
    const con = `${nombre}, con ${nombreModificador(paso)} y ${nombreTecla(paso.code, layout).replace(/ \(.*\)$/, '')}`;
    return `${con}: el ${dedo} ${mov ? `${verbo(mov)} desde ${reposo}` : 'no se mueve de su sitio'}.`;
  }
  return mov
    ? `${nombre}, con el ${dedo}: ${verbo(mov)} desde ${reposo} y vuelve a ${reposo}.`
    : `${nombre}, con el ${dedo}: ${paso.finger === 'thumb' ? 'sin mover la mano' : 'es su sitio'}.`;
}

/** La frase de un carácter, o vacía si esta distribución no lo escribe. */
export function gestoDe(ch: string, layout: Layout): string {
  const pasos = buildIndex(layout).get(ch);
  if (!pasos) return '';
  const primera = gestoDePaso(pasos[0], layout);
  const vocal = pasos[1];
  if (!vocal) return primera;
  const con = vocal.shift ? ` con ${nombreModificador(vocal)}` : '';
  return `${primera} No se ve nada hasta la ${vocal.char.toUpperCase()}${con}.`;
}

/* --- Muchas teclas a la vez: por dedos simétricos --------------------------- */

type Clase = 'index' | 'middle' | 'ring' | 'pinky' | 'thumb';
const LOS_DOS: Record<Clase, string> = {
  index: 'los índices', middle: 'los dedos corazón', ring: 'los anulares',
  pinky: 'los meñiques', thumb: 'los pulgares',
};
export const claseDe = (dedo: Finger): Clase => dedo.replace(/^[lr]-/, '') as Clase;

/** «El 4 y el 5, con el índice izquierdo, y el 6 y el 7, con el derecho: suben…» */
function gestoDeGrupo(clase: Clase, pasos: readonly KeyStep[], layout: Layout): string {
  const nombres = (lista: readonly KeyStep[]): string => enumerar(lista.map((p) => nombreDe(p.char)));
  const izq = pasos.filter((p) => p.finger.startsWith('l-'));
  const der = pasos.filter((p) => !p.finger.startsWith('l-'));
  const quien = izq.length === 0 || der.length === 0
    ? `${nombres(pasos)}, con el ${FINGER_NAMES[pasos[0].finger]}`
    : pasos.length === 2
      ? `${nombres([...izq, ...der])}, con ${LOS_DOS[clase]}`
      : `${nombres(izq)}, con el ${FINGER_NAMES[izq[0].finger]}, y ${nombres(der)}, con el derecho`;

  const mov = movimientoHasta(pasos[0].code, pasos[0].finger, layout);
  let gesto: string;
  if (mov) {
    const reposos = [...new Set(pasos.map((p) => p.finger))]
      .map((d) => nombreTecla(teclaDeReposo(d, layout)!.code, layout));
    gesto = `${verbo({ ...mov, lado: '' }, true)} desde ${enumerar(reposos)}, y vuelven`;
  } else {
    gesto = clase === 'index' ? 'llevan un relieve para encontrarlas sin mirar' : 'ahí descansan';
  }
  return `${mayuscula(quien)}: ${gesto}.`;
}

/** Agrupa conservando el orden de llegada. */
function agrupar<T, K>(lista: readonly T[], clave: (x: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>();
  for (const x of lista) m.set(clave(x), [...(m.get(clave(x)) ?? []), x]);
  return m;
}

/** Lo que se cuenta de una tecla que estrena varios signos: el suelto y el de Mayús. */
function gestoDeTecla(pasos: readonly KeyStep[], layout: Layout): string {
  if (pasos.length === 1) return gestoDePaso(pasos[0], layout);
  const [primero, ...resto] = [...pasos]
    .sort((a, b) => Number(a.shift || a.altgr) - Number(b.shift || b.altgr));
  return [
    // «Y vuelve a la Ñ» ya se ha entendido: aquí lo que no cabe es otra línea.
    gestoDePaso(primero, layout).replace(/ y vuelve a .*$/, '.'),
    ...resto.map((p) => `Con ${nombreModificador(p)}, ${nombreDe(p.char)}.`),
  ].join(' ');
}

function gestosDe(chars: readonly string[], layout: Layout): string[] {
  const indice = buildIndex(layout);
  const conPasos = chars.flatMap((ch) => {
    const pasos = indice.get(ch);
    return pasos ? [{ ch, pasos }] : [];
  });

  // Las mayúsculas no son treinta y tres teclas: son una, y una regla.
  if (conPasos.filter(({ ch }) => esMayuscula(ch)).length > MAX_GESTOS) {
    return [
      'Para una letra de la mano izquierda, mantén Mayús con el meñique derecho.',
      'Para una letra de la mano derecha, mantén Mayús con el meñique izquierdo.',
      'Pulsa la letra con su dedo de siempre y después suelta Mayús.',
      ...(conPasos.some(({ pasos }) => pasos.length > 1)
        ? ['Si lleva tilde, primero la tilde, sin Mayús, y luego la vocal con Mayús.'] : []),
    ];
  }

  const gestos: string[] = [];
  const simples = conPasos.filter(({ pasos }) => pasos.length === 1).map(({ pasos }) => pasos[0]);
  const porTecla = agrupar(simples, (p) => p.code);
  if (porTecla.size > MAX_GESTOS) {
    const grupos = [...agrupar(simples, (p) => claseDe(p.finger))];
    // En la fila de reposo se empieza por los índices, que son los que se encuentran a
    // tientas; en las demás manda el orden en que se leen las teclas.
    if (simples.every((p) => !movimientoHasta(p.code, p.finger, layout))) grupos.reverse();
    gestos.push(...grupos.map(([clase, pasos]) => gestoDeGrupo(clase, pasos, layout)));
  } else {
    gestos.push(...[...porTecla.values()].map((pasos) => gestoDeTecla(pasos, layout)));
  }

  const compuestos = conPasos.filter(({ pasos }) => pasos.length > 1);
  for (const [, grupo] of agrupar(compuestos, ({ pasos }) => pasos[0].char)) {
    if (grupo.length === 1) gestos.push(gestoDe(grupo[0].ch, layout));
    else {
      gestos.push(
        gestoDePaso(grupo[0].pasos[0], layout),
        `Son dos pulsaciones: primero ${nombreDe(grupo[0].pasos[0].char)}, y no se ve nada; ` +
          'después la vocal, y sale la letra entera.',
      );
    }
  }
  return gestos;
}

/** Lo que hay que saber de las teclas de una lección antes de escribir su texto. */
export function tecnicaDe(leccion: Lesson, layout: Layout): Tecnica {
  const indice = buildIndex(layout);
  const chars = [...leccion.nuevas];
  const teclas = new Set<string>();
  const modificadores = new Set<string>();
  const mayusculas = chars.filter(esMayuscula).length > MAX_GESTOS;
  for (const ch of chars) {
    const paso = indice.get(ch)?.[0];
    if (!paso) continue;
    const mod = modificadorDe(paso);
    if (mayusculas) { if (mod) teclas.add(mod.code); continue; }
    teclas.add(paso.code);
    if (mod) modificadores.add(mod.code);
  }

  const nuevas = teclasNuevas(leccion, layout);
  // Una lista de seis signos no se lee: ahí el nombre de la lección dice más.
  const lista = nuevas.length > MAX_GESTOS && !chars.some(esLetra)
    ? leccion.title.toLowerCase()
    : enumerar(nuevas.map((t) => t.nombre));
  return {
    titulo: `${nuevas.length === 1 ? 'Tecla nueva' : 'Teclas nuevas'}: ${lista}`,
    gestos: gestosDe(chars, layout),
    teclas,
    modificadores,
  };
}
