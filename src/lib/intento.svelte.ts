/**
 * El intento en curso: qué se lleva tecleado, qué teclas se han fallado y si está
 * en pausa. Vive aparte de `App` porque hay muchas formas de abandonarlo (cambiar de
 * lección, empezar de nuevo, salir al inicio, cambiar de perfil) y todas tienen que
 * hacer exactamente lo mismo. Cuando cada una llevaba su copia, una olvidaba quitar
 * la pausa y otra dejaba las métricas del texto anterior.
 *
 * Aquí no se sabe nada de vistas ni de qué se practica: solo hay una manera de
 * tirar un intento, `descartar()`, y una de darlo por bueno, `guardar()`.
 */
import { anotarFallo, claveDe, clavesDe, MAYUSCULAS, mejorTecla, teclasConMasFallos, type TeclaConFallos } from './fallos';
import { DOMINADA, dominioDe, registrar, type EstadoTecla } from './keyboard/dominio';
import type { Stats } from './keyboard/engine';
import type { Layout } from './keyboard/layouts';
import { recienDominadas } from './storage/comparacion';
import type { Almacen } from './storage/almacen';
import type { Sesion } from './storage/progreso';

export const STATS_CERO: Stats = { wpm: 0, accuracy: 100, correct: 0, typed: 0, elapsedMs: 0 };

/** Lo que se sabe de las teclas al acabar un intento. */
export interface Balance {
  /** Las que más han costado; nunca una de `dominadas`. */
  costaron: TeclaConFallos[];
  /** Las que acaban de dejar de necesitar la letra, por su `code`. */
  dominadas: readonly string[];
  /** La que mejor ha salido, ya nombrada. */
  mejor: string | null;
  /** Espacios acertados a la primera: no son letras, y al contarlas se descuentan. */
  espacios: number;
}

export interface Resultado extends Balance {
  stats: Stats;
  record: boolean;
  /** La lección ya estaba superada antes de este intento. */
  superadaAntes: boolean;
  /** Más precisión que en cualquier intento anterior de esta lección; falso en el primero. */
  mejora: boolean;
}

export function sesionDe(leccion: string, stats: Stats, ahora = new Date()): Sesion {
  return {
    leccion,
    ppm: stats.wpm,
    pctAcierto: stats.accuracy,
    aciertos: stats.correct,
    escritos: stats.typed,
    ms: Math.round(stats.elapsedMs),
    terminadaEn: ahora.toISOString(),
  };
}

export class Intento {
  pausado = $state(false);
  /** Métricas en vivo, que pinta la barra. */
  stats = $state.raw<Stats>(STATS_CERO);
  /** Lo que enseña el diálogo de fin de lección; `null` mientras se practica. */
  resultado = $state.raw<Resultado | null>(null);
  /** El último guardado falló: lo practicado solo vale hasta cerrar la aplicación. */
  errorGuardado = $state(false);
  /** Intentos acumulados por tecla, que deciden cuánta ayuda visual retirar. */
  teclas = $state.raw<ReadonlyMap<string, EstadoTecla>>(new Map());

  /** Lo que había antes de este intento: es a donde se vuelve si se abandona. */
  #base: ReadonlyMap<string, EstadoTecla> = new Map();
  /** Fallos de este intento, por `claveDe`; aparte del dominio, que es una media de semanas. */
  #fallos = new Map<string, number>();
  #aciertos = new Map<string, number>();
  /** Teclas que ya son un punto en el teclado sin que ningún resultado lo haya dicho. */
  #sinContar = new Set<string>();

  /** Sustituye el dominio por el que hay en disco: otro perfil, una copia restaurada. */
  cargarTeclas(teclas: ReadonlyMap<string, EstadoTecla>): void {
    this.teclas = teclas;
    this.#base = teclas;
    this.#sinContar = new Set();
  }

  /**
   * Un intento sobre una tecla. `cuenta` es si sirve para decidir que se domina, y eso va
   * siempre por tecla. Lo que ha costado va por `caracter`, el que se pedía; `paso` es qué
   * pulsación suya es: una mayúscula con tilde son dos y se cuenta una vez.
   */
  anotar(code: string, acierto: boolean, ms: number, cuenta: boolean, caracter?: string, paso = 0): void {
    const clave = caracter === undefined ? code : claveDe(caracter, code);
    if (clave === code || paso === 0) {
      this.#fallos = anotarFallo(this.#fallos, clave, acierto);
      if (acierto) this.#aciertos.set(clave, (this.#aciertos.get(clave) ?? 0) + 1);
    }
    // Fallar una mayúscula no es no saber dónde está la letra: contándolo, Progreso mandaba
    // repasar letras que ya salían con soltura. Lo que cuesta lo dice el resultado.
    // Con el € pasa lo mismo: sale en la E, y fallarlo no es haber olvidado la E.
    const signoEnLetra = caracter !== undefined && code.startsWith('Key') && !/\p{L}/u.test(caracter);
    if (!cuenta || clave === MAYUSCULAS || signoEnLetra) return;
    const m = new Map(this.teclas);
    m.set(code, registrar(m.get(code), acierto, ms));
    this.teclas = m;
  }

  /**
   * Lo que hubiera a medias deja de contar. El dominio vuelve a lo guardado: si no, se
   * podría acumular a base de empezar y dejarlo. Tras `guardar()` lo guardado ya es
   * lo de este intento, así que descartar un resultado no pierde nada.
   */
  descartar(): void {
    this.teclas = this.#base;
    this.#olvidarCuenta();
    this.resultado = null;
    this.pausado = false;
    this.stats = STATS_CERO;
  }

  #olvidarCuenta(): void {
    this.#fallos = new Map();
    this.#aciertos = new Map();
  }

  /**
   * Cómo ha ido cada tecla. Hay que pedirlo antes de `guardar()`, que empieza otra cuenta.
   * `nuevas` son los caracteres que estrena la lección, que se nombran antes que los demás.
   */
  balance(layout: Layout, nuevas = ''): Balance {
    const recientes = recienDominadas(this.#base, this.teclas);
    const pendientes = [...this.#sinContar].filter((c) => !recientes.includes(c) && !this.#fallos.has(c)
      && dominioDe(this.teclas.get(c)) >= DOMINADA);
    const dominadas = [...recientes, ...pendientes];
    const estrena = clavesDe(nuevas, layout);
    const sinAcertar = new Set([...estrena].filter((c) => !this.#aciertos.has(c)));
    return {
      costaron: teclasConMasFallos(this.#fallos, 2, layout, dominadas, estrena, sinAcertar),
      dominadas,
      mejor: mejorTecla(this.#aciertos, this.#fallos, layout),
      espacios: this.#aciertos.get('Space') ?? 0,
    };
  }

  /**
   * Si el resultado ha dicho qué teclas pasan a un punto. Solo cabe un mensaje secundario,
   * y cuando lo ocupa lo que costó, la letra desaparecía sin que nadie lo explicara: se
   * guarda para el siguiente resultado que tenga sitio.
   */
  logroDicho(dicho: boolean): void {
    if (!this.resultado) return;
    this.#sinContar = new Set(dicho ? [] : this.resultado.dominadas);
  }

  /**
   * Da el intento por terminado y lo guarda. El dominio por tecla se persiste aquí y
   * no en cada pulsación: escribir en la base de datos sesenta veces por minuto no
   * aporta nada y se nota. Que falle no puede tumbar la práctica: lo practicado ya
   * no se descarta, y el siguiente guardado lo vuelve a intentar.
   *
   * Casi siempre es una sesión; una parte de «Busca tu punto de partida» deja varias.
   */
  async guardar(almacen: Almacen | null, ...sesiones: readonly Sesion[]): Promise<void> {
    this.errorGuardado = false;
    // Se guarda lo de ahora: mientras se escribe en disco puede empezar otro intento.
    const teclas = this.teclas;
    this.#base = teclas;
    this.#olvidarCuenta();
    try {
      for (const s of sesiones) await almacen?.guardar(s);
      await almacen?.guardarTeclas(teclas);
    } catch (err) {
      this.errorGuardado = true;
      console.warn('[libretype] no se pudo guardar la sesión:', err);
    }
  }
}
