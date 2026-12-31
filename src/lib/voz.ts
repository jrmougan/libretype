/**
 * Cómo habla la aplicación según el tono elegido.
 *
 * El mismo hecho —has terminado la lección— se cuenta distinto a un niño de
 * ocho años y a un adulto de setenta. Lo que a uno le motiva, al otro le suena
 * condescendiente, y esa sensación de «esto no es para mí» es la razón número
 * uno por la que las personas mayores abandonan una aplicación.
 *
 * Lo que cambia es el tono, no la información: los dos textos dicen lo mismo.
 * Cuál toca en cada resultado lo decide `resultado.ts`.
 */
import type { Tono } from './preferencias';

export interface Voz {
  /** Una lección de fuera del temario, que no se supera ni se deja de superar. */
  terminada: string;
  /** Se ha superado por primera vez. */
  superada: string;
  record: string;
  /** Ya estaba superada y ha vuelto a salir. */
  repetida: string;
  /** Ya estaba superada y hoy no ha salido: ni elogio ni reproche. */
  yaSuperada: string;
  /** Sin nada mejor que decir de un intento: lo cierto es que se ha terminado. */
  final: string;
  /** Se han enseñado todas las letras. */
  alfabeto: string;
  /** Se ha superado la última lección. */
  temario: string;
  continua: string;
  fluidez: string;
  refuerzo: string;
  texto: string;
  repetir: string;
  /** Encabeza el panel de progreso. */
  progreso: string;
  /**
   * Invitación a repasar teclas que se superaron hace tiempo. El sujeto son las
   * teclas y no la persona: decir «llevas dos semanas sin practicar» sería
   * reprender, y eso está prohibido en los dos tonos.
   */
  repaso: string;
  /**
   * Encabeza las teclas que más costaron en el intento («…: la P y la tilde»).
   * El sujeto son las teclas, no la persona, por la misma razón que en `repaso`.
   */
  costaron: string;
  /** Lo mismo cuando es una sola. */
  costo: string;
  /** Lo mismo si hay algo que no es una tecla: «las mayúsculas» o «las comillas». */
  loQueCosto: string;
  /** Cierra esa lista sin reprender: lo que costó se asienta practicando. */
  costaronAnimo: string;
}

const JUEGO: Voz = {
  terminada: '¡Has llegado al final!',
  superada: '¡Lección superada!',
  record: '¡Nunca habías ido tan rápido en esta lección!',
  repetida: '¡Te ha vuelto a salir!',
  yaSuperada: 'Esta lección ya la tienes superada',
  final: '¡Has llegado al final!',
  alfabeto: '¡Ya conoces todas las letras!',
  temario: '¡Has completado el temario!',
  continua: '¡Repaso hecho!',
  fluidez: '¡Práctica hecha!',
  refuerzo: '¡Teclas repasadas!',
  texto: '¡Texto terminado!',
  repetir: 'Otra vez',
  progreso: 'Lo que llevas conseguido',
  repaso: '¡Hora de repasar! Algunas teclas piden otra vuelta.',
  costaron: 'Las que más se han resistido:',
  costo: 'La que más se ha resistido:',
  loQueCosto: 'Lo que más se ha resistido:',
  costaronAnimo: '¡Con un poco de práctica sale!',
};

const SOBRIO: Voz = {
  terminada: 'Lección terminada.',
  superada: 'Lección superada',
  record: 'Tu mejor marca en esta lección',
  repetida: 'Te ha vuelto a salir bien',
  yaSuperada: 'Esta lección ya la tienes superada',
  final: 'Has llegado hasta el final',
  alfabeto: 'Ya conoces todas las letras',
  temario: 'Has completado el temario',
  continua: 'Repaso terminado',
  fluidez: 'Práctica terminada',
  refuerzo: 'Teclas repasadas',
  texto: 'Texto terminado',
  repetir: 'Repetir',
  progreso: 'Tu progreso',
  repaso: 'Algunas teclas que ya conoces llevan tiempo sin salir.',
  costaron: 'Las teclas que más costaron esta vez:',
  costo: 'La tecla que más costó esta vez:',
  loQueCosto: 'Lo que más costó esta vez:',
  costaronAnimo: 'Es normal; se asienta practicando.',
};

export const VOCES: Record<Tono, Voz> = { juego: JUEGO, sobrio: SOBRIO };

/** El tono sobrio es el que se usa mientras no haya elegido: nunca infantiliza por defecto. */
export function vozDe(tono: Tono | null): Voz {
  return VOCES[tono ?? 'sobrio'];
}

/**
 * Qué son las «ppm», igual en los dos tonos porque es información, no ánimo.
 * El motor cuenta cada cinco caracteres acertados como una palabra.
 */
export const QUE_ES_PPM =
  'ppm son palabras por minuto: cuántas palabras escribirías en un minuto a este ritmo. ' +
  'Cada cinco letras acertadas cuentan como una palabra.';
