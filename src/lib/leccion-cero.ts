/**
 * Contenido de la lección cero.
 *
 * Va aparte del componente para poder probarlo: un `code` mal escrito dejaría
 * al alumno atascado en un paso que no se puede completar, y en una pantalla
 * pensada justamente para quien no sabe qué está pasando eso es grave.
 */
import type { Finger } from './keyboard/layouts';

export interface PasoPide {
  code: string;
  /** Sin artículo: siempre va detrás de «la». */
  comoSeLlama: string;
  dedo: Finger;
}

/** Lo que se puede señalar en el dibujo de la postura. */
export type ParteCuerpo = 'espalda' | 'pies' | 'pantalla' | 'codos' | 'munecas';

export interface Paso {
  /** La frase corta y grande: con ella y el dibujo tiene que bastar. */
  titulo: string;
  /** El texto completo. Se lee: no es un pie de foto que se pueda quitar. */
  cuerpo: string[];
  /** Teclas señaladas en el teclado de la pantalla, por `code`. */
  guia: string[];
  /** Qué se dibuja al lado. `camino` es la línea que sube con un tramo llano. */
  dibujo: 'postura' | 'teclado' | 'camino';
  /** En la postura, qué señala cada una de las primeras frases del cuerpo, en orden. */
  marcas?: ParteCuerpo[];
  /** Si el paso pide pulsar algo, qué espera. */
  pide?: PasoPide[];
  /** Una palabra corta en la que equivocarse a propósito. */
  palabra?: PasoPide[];
}

/** La fila de reposo del teclado español. */
export const REPOSO = [
  'KeyA', 'KeyS', 'KeyD', 'KeyF',
  'KeyJ', 'KeyK', 'KeyL', 'Semicolon',
];

const A: PasoPide = { code: 'KeyA', comoSeLlama: 'A', dedo: 'l-pinky' };
const S: PasoPide = { code: 'KeyS', comoSeLlama: 'S', dedo: 'l-ring' };
const D: PasoPide = { code: 'KeyD', comoSeLlama: 'D', dedo: 'l-middle' };
const F: PasoPide = { code: 'KeyF', comoSeLlama: 'F', dedo: 'l-index' };
const J: PasoPide = { code: 'KeyJ', comoSeLlama: 'J', dedo: 'r-index' };
const K: PasoPide = { code: 'KeyK', comoSeLlama: 'K', dedo: 'r-middle' };
const L: PasoPide = { code: 'KeyL', comoSeLlama: 'L', dedo: 'r-ring' };
const N: PasoPide = { code: 'Semicolon', comoSeLlama: 'Ñ', dedo: 'r-pinky' };

/**
 * Una idea y una acción por pantalla. El texto se reparte en más pasos antes que
 * apretarlo: al 200% cada paso tiene que caber entero en 1280x800.
 */
export const PASOS: Paso[] = [
  {
    titulo: 'La espalda apoyada y los pies en el suelo',
    dibujo: 'postura',
    marcas: ['espalda', 'pies'],
    cuerpo: [
      'La espalda, apoyada en el respaldo.',
      'Los pies, planos en el suelo. Si no llegan, ponles debajo una caja o un libro grueso.',
      'Esto no es una formalidad: teclear con la postura torcida cansa pronto y, a la larga, puede hacer daño.',
    ],
    guia: [],
  },
  {
    titulo: 'Los codos cerca y las muñecas rectas',
    dibujo: 'postura',
    marcas: ['pantalla', 'codos', 'munecas'],
    cuerpo: [
      'La pantalla, más o menos a la altura de los ojos, para no bajar la cabeza.',
      'Los codos, cerca del cuerpo y formando un ángulo recto.',
      'Las muñecas, rectas: no las apoyes en la mesa mientras escribes.',
    ],
    guia: [],
  },
  {
    titulo: 'Cada dedo tiene su tecla',
    dibujo: 'teclado',
    cuerpo: [
      'Esta hilera se llama fila de reposo, y es la casa de tus dedos: cada uno tiene su tecla y siempre vuelve a ella.',
      'Mano izquierda: el meñique en la A, el anular en la S, el corazón en la D y el índice en la F.',
      'Mano derecha: el índice en la J, el corazón en la K, el anular en la L y el meñique en la Ñ.',
      'Los pulgares se quedan flotando sobre la barra espaciadora. No hacen nada más.',
    ],
    guia: REPOSO,
    pide: [A, S, D, F, J, K, L, N],
  },
  {
    titulo: 'La F y la J tienen un relieve',
    dibujo: 'teclado',
    cuerpo: [
      'Pasa la yema del índice por encima de la F y de la J. Notarás una rayita en relieve que las otras teclas no tienen.',
      'No es un defecto: está puesta a propósito, y es el truco entero de escribir sin mirar. Te permite colocar las manos a tientas y saber que están bien.',
      'Pruébalo ahora: aparta la vista del teclado, busca los dos relieves con los índices y coloca los otros dedos a los lados.',
    ],
    guia: ['KeyF', 'KeyJ'],
    pide: [F, J],
  },
  {
    titulo: 'El espacio se pulsa con el pulgar',
    dibujo: 'teclado',
    cuerpo: [
      'La barra espaciadora se pulsa con un pulgar, el que te resulte cómodo. Nunca con otro dedo, porque eso obliga a sacar la mano de su sitio.',
      'Prueba a pulsarla una vez sin mover de la fila de reposo el resto de los dedos.',
    ],
    guia: ['Space'],
    pide: [{ code: 'Space', comoSeLlama: 'barra espaciadora', dedo: 'thumb' }],
  },
  {
    titulo: 'Si te equivocas, no pasa nada',
    dibujo: 'teclado',
    cuerpo: [
      'Al fallar, el cursor se queda donde está y te espera. Pulsa la letra que toca y sigue: no hay que borrar nada.',
      'La tecla de borrar, Retroceso, también funciona, pero no te hace falta.',
      'Y si necesitas parar en mitad de una lección, pulsa la tecla Esc, arriba a la izquierda: se queda en pausa hasta que vuelvas.',
    ],
    guia: [],
    palabra: [S, A, L],
  },
  {
    titulo: 'Mira la pantalla, no las manos',
    dibujo: 'postura',
    cuerpo: [
      'Al principio irás despacio y querrás mirar el teclado. Es normal: le pasa a todo el mundo.',
      'Mirar es justo lo que frena el aprendizaje: mientras los ojos buscan la tecla, los dedos no memorizan dónde está. Se avanza más yendo despacio sin mirar que rápido mirando.',
      'Si te pierdes, busca los relieves de la F y la J con los índices y vuelve a empezar. Para eso están.',
    ],
    guia: [],
  },
  {
    titulo: 'Un rato cada día, y sin prisa',
    dibujo: 'camino',
    cuerpo: [
      // Horizonte realista, sin cifras: una cifra sería una meta que se puede incumplir.
      'Aprender a escribir sin mirar lleva unas semanas, un rato cada día. Más vale poco y a menudo que mucho de golpe.',
      'Habrá un tramo en el que parezca que no avanzas. Le pasa a todo el mundo y forma parte del aprendizaje: si sigues practicando, se pasa.',
      'Ya puedes ponerte a practicar. Esta pantalla sigue en Inicio, en «Antes de empezar», por si quieres repasarla.',
    ],
    guia: [],
  },
];

/** Teclas que no son una respuesta: se dejan pasar sin decir nada. */
const APARTE = /^(Tab|Escape|ContextMenu|(Shift|Control|Alt|Meta|OS)(Left|Right)|(Caps|Num|Scroll)Lock|Fn|F\d+|Print.*|Pause|Insert|(Audio|Media|Browser|Launch).*|Unidentified|)$/;

/**
 * Mayús, Mayús+Tab o el Ctrl de Ctrl y + no son un intento de acertar. Contestar «esa no
 * es» a quien solo quería agrandar la letra, y encima impedírselo, era lo peor de esta
 * pantalla.
 */
export function esRespuesta(ev: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'metaKey'>): boolean {
  return !ev.ctrlKey && !ev.altKey && !ev.metaKey && !APARTE.test(ev.code);
}
