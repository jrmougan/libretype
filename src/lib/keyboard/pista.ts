/**
 * Lo que dice la pista, en un solo sitio: la tarjeta de la vista (`PistaDedo`) y la
 * región viva del lector de pantalla (`Drill`) no pueden contar cosas distintas.
 *
 * Tras un fallo dice dónde está el cursor y con qué dedo se sigue. Nunca reprende:
 * no nombra el error, nombra la salida.
 */
import { nombreCaracter } from '../fallos';
import { etiquetasModificadores, FINGER_NAMES, type Finger, type KeyStep } from './layouts';

/** Equivocados seguidos en la misma posición para pasar a «Te espero aquí». */
export const ESPERA_TRAS = 3;

export interface DatosPista {
  /** La pulsación que toca. */
  paso: KeyStep | null;
  /** Si `paso` es una tecla muerta, la que la completa. */
  despues?: KeyStep | null;
  /** El carácter de la lección. Sin él, el del propio paso. */
  caracter?: string | null;
  /** Caracteres equivocados seguidos en esta posición. */
  seguidos?: number;
  bloqMayus?: boolean;
  /** Con la letra grande solo hay una línea: frases más cortas, los mismos datos. */
  corta?: boolean;
}

export interface Pista { titulo: string; descripcion: string }

/** La Mayús que se pulsa es la de la mano contraria a la de la letra. */
export const mayusPara = (dedo: Finger): 'ShiftLeft' | 'ShiftRight' =>
  dedo.startsWith('l-') ? 'ShiftRight' : 'ShiftLeft';

export interface Modificador { code: string; rotulo: string; dedo: Finger; nombreDedo: string }

/** El modificador que hay que mantener, con su dedo; null si no hace falta. */
export function modificadorDe(paso: KeyStep): Modificador | null {
  if (paso.shift) {
    const code = mayusPara(paso.finger);
    const dedo: Finger = code === 'ShiftLeft' ? 'l-pinky' : 'r-pinky';
    return { code, rotulo: 'Mayús', dedo, nombreDedo: FINGER_NAMES[dedo] };
  }
  if (paso.altgr) {
    return {
      code: 'AltRight', rotulo: etiquetasModificadores().altRight,
      dedo: 'thumb', nombreDedo: 'pulgar derecho',
    };
  }
  return null;
}

/** Cada tecla muerta con su nombre: decir «Acento» en la ü era decir otra cosa. */
const ACENTOS: Record<string, { nombre: string; con: string }> = {
  '´': { nombre: 'Acento', con: 'el acento' },
  '¨': { nombre: 'Diéresis', con: 'la diéresis' },
  '`': { nombre: 'Acento grave', con: 'el acento grave' },
  '^': { nombre: 'Circunflejo', con: 'el circunflejo' },
};
const esLetra = (ch: string): boolean => ch.toLowerCase() !== ch.toUpperCase();

/** La tecla dentro de una frase: la letra a secas, el signo entre comillas. */
const tecla = (paso: KeyStep): string =>
  paso.char === ' ' ? 'Espacio' : esLetra(paso.char) ? paso.char.toUpperCase() : `«${paso.char}»`;

/** «Mayús con el meñique derecho y E con el corazón izquierdo». */
function pulsaciones(paso: KeyStep, corta: boolean): string {
  const dedo = FINGER_NAMES[paso.finger];
  const mod = modificadorDe(paso);
  if (!mod) return `con el ${dedo}`;
  return corta
    ? `${mod.rotulo}, ${mod.nombreDedo}; ${tecla(paso)}, ${dedo}`
    : `${mod.rotulo} con el ${mod.nombreDedo} y ${tecla(paso)} con el ${dedo}`;
}

export function pistaDe(d: DatosPista): Pista {
  const { paso, despues = null, seguidos = 0, corta = false } = d;
  if (d.bloqMayus) {
    return {
      titulo: corta
        ? 'Bloq Mayús está puesto: púlsala una vez'
        : 'Bloq Mayús está puesto: púlsala una vez para quitarla',
      descripcion: '',
    };
  }
  if (!paso) return { titulo: '', descripcion: '' };

  const mod = modificadorDe(paso);
  const como = pulsaciones(paso, corta);
  const acento = paso.dead ? (ACENTOS[paso.char] ?? ACENTOS['´']) : null;
  const descripcion = !acento ? ''
    : `Es ${acento.con.startsWith('la') ? 'una' : 'un'} ${acento.nombre.toLowerCase()}: no se verá nada hasta ` +
      (despues ? `que pulses ${despues.shift ? 'Mayús y ' : ''}la ${despues.char}.` : 'la letra siguiente.');

  if (seguidos > 0) {
    const caracter = d.caracter ?? paso.char;
    const entrada = seguidos >= ESPERA_TRAS ? 'Te espero aquí:' : 'Aquí va';
    // Con el acento ya puesto, lo que falta es la vocal, no la letra entera.
    const segunda = !acento && caracter !== paso.char;
    const inicio = segunda ? `Ahora ${nombreCaracter(paso.char)}` : `${entrada} ${nombreCaracter(caracter)}`;
    const detalle = acento ? `primero ${acento.con}, ${como}` : como;
    return { titulo: `${inicio}${mod || acento ? ':' : ','} ${detalle}`, descripcion };
  }

  if (acento) {
    return { titulo: `${acento.nombre}${mod ? ':' : ''} ${como}`, descripcion };
  }
  if (mod) return { titulo: como, descripcion };
  return { titulo: `${paso.char === ' ' ? 'Espacio' : `«${paso.char}»`} ${como}`, descripcion };
}

/**
 * Lo mismo para la región viva. En una letra doble la frase sería idéntica a la
 * anterior y el lector se callaría justo cuando hay que repetir.
 */
export function anuncioDe(d: DatosPista, repetida: boolean): string {
  const { titulo, descripcion } = pistaDe(d);
  const frase = [titulo, descripcion].filter(Boolean).join('. ');
  if (!repetida || !d.paso || d.seguidos || d.bloqMayus) return frase;
  const ch = d.caracter === ' ' ? 'espacio' : (d.caracter ?? d.paso.char);
  const resto = frase.replace(/^«[^»]*» |^Espacio /, '');
  return `Otra vez ${ch}, ${resto}`;
}
