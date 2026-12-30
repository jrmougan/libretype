/**
 * Por dónde va la lección: el cursor espera.
 *
 * Antes se comparaba posición a posición, y omitir o repetir UNA letra dejaba en
 * rojo todo lo que venía detrás aunque estuviera bien escrito. Aquí, ante un
 * carácter equivocado la posición no avanza: se anota el fallo y se sigue al
 * acertar, sin obligar a borrar nada.
 *
 * Es una función pura de lo **confirmado** (`TypingEngine.committed`) frente al
 * objetivo. No toca el campo ni mira el `keydown`: el campo conserva también lo
 * equivocado, y por eso Retroceso funciona solo. Borrar un carácter erróneo no
 * mueve la posición; borrar uno bueno la retrocede una. Lo que está en composición
 * no llega hasta aquí, así que un acento a medias no cuenta.
 *
 * Lo único que no se deduce del campo es la memoria del intento (qué posiciones
 * salieron a la primera), porque al borrar desaparecería. Va en el propio estado:
 * se pasa el anterior y se devuelve el siguiente.
 */

export interface Avance {
  /** Lo confirmado de lo que sale este estado. */
  readonly confirmado: string;
  /** Posiciones completadas; también el índice del carácter que toca. */
  readonly pos: number;
  /** Cuántos caracteres de `confirmado` se han mirado: lo que sobre tras acabar no cuenta. */
  readonly leidos: number;
  /**
   * El primer intento de cada posición: `true` a la primera, `false` con fallo y
   * hueco si aún no se ha intentado. No cambia nunca una vez puesto: diez teclas mal
   * son un fallo, y borrar y repetir ni suma aciertos ni los quita.
   */
  readonly primera: readonly (boolean | undefined)[];
  /** Caracteres equivocados seguidos en la posición actual, tal como están en el campo. */
  readonly seguidos: number;
  /** Se deduce Bloq Mayús de lo escrito, sin que el sistema lo haya dicho. */
  readonly bloqPresunto: boolean;
  /** Posiciones que se han decidido en este paso, para apuntarlas una sola vez. */
  readonly decididas: readonly Decidida[];
  /** Por cada carácter mirado, si es un fallo de verdad o cosa de Bloq Mayús. */
  readonly clases: readonly Clase[];
}

export interface Decidida {
  pos: number;
  acierto: boolean;
  /** Índice en `confirmado` del carácter que la decidió: su sello da el tiempo. */
  indice: number;
}

/**
 * `duda` es una mayúscula donde iba su minúscula, sin Mayús pulsada: puede ser un
 * fallo o el principio de Bloq Mayús. Lo decide el carácter siguiente.
 */
type Clase = 'bien' | 'mal' | 'bloqueo' | 'duda';

/** Lo que se sabe del teclado al llegar el carácter. */
export interface Teclado {
  /** El sistema dice que Bloq Mayús está puesto. */
  bloqMayus?: boolean;
  /** Hay una Mayús pulsada: la mayúscula es a propósito, no de Bloq Mayús. */
  mayus?: boolean;
}

export const AVANCE_INICIAL: Avance = {
  confirmado: '', pos: 0, leidos: 0, primera: [], seguidos: 0,
  bloqPresunto: false, decididas: [], clases: [],
};

const esLetra = (ch: string): boolean => ch.toLowerCase() !== ch.toUpperCase();

/** Una mayúscula donde iba esa misma letra en minúscula. */
const esSuMayuscula = (ch: string, esperado: string | undefined): boolean =>
  esperado !== undefined && ch !== esperado && ch === esperado.toUpperCase();

export function avanzar(
  previo: Avance,
  confirmado: string,
  objetivo: string,
  teclado: Teclado = {},
): Avance {
  // Lo que ya estaba conserva su clasificación: quitar Bloq Mayús no puede convertir
  // en fallos las letras que entraron con él puesto.
  let comun = 0;
  const tope = Math.min(previo.leidos, confirmado.length);
  while (comun < tope && previo.confirmado[comun] === confirmado[comun]) comun++;

  const primera = [...previo.primera];
  const decididas: Decidida[] = [];
  const clases: Clase[] = [];
  let bloqPresunto = previo.bloqPresunto;
  let pos = 0;
  let seguidos = 0;

  const decidir = (p: number, acierto: boolean, indice: number): void => {
    if (primera[p] !== undefined) return;
    primera[p] = acierto;
    decididas.push({ pos: p, acierto, indice });
  };

  // Una duda que se borra era un fallo corregido.
  const ultima = previo.leidos - 1;
  if (previo.clases[ultima] === 'duda' && ultima >= comun) decidir(previo.pos, false, ultima);

  let i = 0;
  for (; i < confirmado.length && pos < objetivo.length; i++) {
    const ch = confirmado[i];
    const esperado = objetivo[pos];
    const nuevo = i >= comun;

    if (ch === esperado) {
      if (clases[i - 1] === 'duda') { clases[i - 1] = 'mal'; decidir(pos, false, i - 1); }
      // Una minúscula acertada es la prueba de que Bloq Mayús ya no está.
      if (nuevo && esLetra(ch) && ch === ch.toLowerCase()) bloqPresunto = false;
      decidir(pos, true, i);
      clases.push('bien');
      pos++;
      continue;
    }

    let clase: Clase = 'mal';
    if (!nuevo) {
      clase = previo.clases[i];
    } else if (teclado.bloqMayus || bloqPresunto) {
      if (!teclado.bloqMayus && esLetra(ch) && ch === ch.toLowerCase()) bloqPresunto = false;
      // Con la posición esperando una letra, nada de lo que entre dice si se sabe:
      // quien no mira la pantalla sigue con el resto de la palabra.
      else if (esLetra(esperado)) clase = 'bloqueo';
      if (teclado.bloqMayus && clases[i - 1] === 'duda') clases[i - 1] = 'bloqueo';
    } else if (!teclado.mayus) {
      if (clases[i - 1] === 'duda'
          && (esSuMayuscula(ch, esperado) || esSuMayuscula(ch, objetivo[pos + 1]))) {
        // Dos seguidas que solo difieren en la caja: es Bloq Mayús, y la primera
        // tampoco era un fallo.
        bloqPresunto = true;
        clases[i - 1] = 'bloqueo';
        clase = 'bloqueo';
      } else if (esSuMayuscula(ch, esperado)) {
        clase = 'duda';
      }
    }
    if (clases[i - 1] === 'duda') { clases[i - 1] = 'mal'; decidir(pos, false, i - 1); }
    if (clase === 'mal') decidir(pos, false, i);
    clases.push(clase);
  }

  for (let j = clases.length - 1; j >= 0 && clases[j] !== 'bien'; j--) {
    if (clases[j] !== 'bloqueo') seguidos++;
  }

  return { confirmado, pos, leidos: i, primera, seguidos, bloqPresunto, decididas, clases };
}

/** El intento, en cifras: lo que necesita `computeStats` además de los sellos. */
export interface Recuento {
  /** Posiciones completadas: nunca pasa de la longitud del objetivo. */
  completadas: number;
  /** De las completadas, las que salieron a la primera. */
  aLaPrimera: number;
  /** Posiciones intentadas alguna vez, aunque se hayan borrado o sigan sin salir. */
  intentadas: number;
  /** De las intentadas, las que salieron a la primera. Borrar no cambia la precisión. */
  acertadas: number;
}

export function recontar(a: Avance): Recuento {
  let aLaPrimera = 0, intentadas = 0, acertadas = 0;
  a.primera.forEach((ok, p) => {
    if (ok === undefined) return;
    intentadas++;
    if (!ok) return;
    acertadas++;
    if (p < a.pos) aLaPrimera++;
  });
  return { completadas: a.pos, aLaPrimera, intentadas, acertadas };
}

/** `corrected`: superada después de fallar. */
export type CharState = 'pending' | 'correct' | 'corrected' | 'current';

/** En qué estado está cada carácter del objetivo. */
export function estadosDe(a: Avance, objetivo: string): CharState[] {
  return [...objetivo].map((_, i) => {
    if (i >= a.pos) return i === a.pos ? 'current' : 'pending';
    return a.primera[i] === false ? 'corrected' : 'correct';
  });
}
