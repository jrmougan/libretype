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
import { anotarFallo, teclasConMasFallos, type TeclaConFallos } from './fallos';
import { registrar, type EstadoTecla } from './keyboard/dominio';
import type { Stats } from './keyboard/engine';
import type { Layout } from './keyboard/layouts';
import { recienDominadas } from './storage/comparacion';
import type { Almacen } from './storage/almacen';
import type { Sesion } from './storage/progreso';

export const STATS_CERO: Stats = { wpm: 0, accuracy: 100, correct: 0, typed: 0, elapsedMs: 0 };

export interface Resultado {
  stats: Stats;
  record: boolean;
  costaron: TeclaConFallos[];
  logro: string;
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
  /** Fallos de este intento; aparte del dominio, que es una media de semanas. */
  #fallos = new Map<string, number>();

  /** Sustituye el dominio por el que hay en disco: otro perfil, una copia restaurada. */
  cargarTeclas(teclas: ReadonlyMap<string, EstadoTecla>): void {
    this.teclas = teclas;
    this.#base = teclas;
  }

  /** Un intento sobre una tecla. `cuenta` es si sirve para decidir que se domina. */
  anotar(code: string, acierto: boolean, ms: number, cuenta: boolean): void {
    this.#fallos = anotarFallo(this.#fallos, code, acierto);
    if (!cuenta) return;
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
    this.#fallos = new Map();
    this.resultado = null;
    this.pausado = false;
    this.stats = STATS_CERO;
  }

  /** Las teclas que más han costado y las que acaban de dejar de necesitar la letra. */
  balance(layout: Layout): { costaron: TeclaConFallos[]; dominadas: readonly string[] } {
    return {
      costaron: teclasConMasFallos(this.#fallos, 3, layout),
      dominadas: recienDominadas(this.#base, this.teclas),
    };
  }

  /**
   * Da el intento por terminado y lo guarda. El dominio por tecla se persiste aquí y
   * no en cada pulsación: escribir en la base de datos sesenta veces por minuto no
   * aporta nada y se nota. Que falle no puede tumbar la práctica: lo practicado ya
   * no se descarta, y el siguiente guardado lo vuelve a intentar.
   */
  async guardar(almacen: Almacen | null, sesion: Sesion): Promise<void> {
    this.errorGuardado = false;
    // Se guarda lo de ahora: mientras se escribe en disco puede empezar otro intento.
    const teclas = this.teclas;
    this.#base = teclas;
    this.#fallos = new Map();
    try {
      await almacen?.guardar(sesion);
      await almacen?.guardarTeclas(teclas);
    } catch (err) {
      this.errorGuardado = true;
      console.warn('[libretype] no se pudo guardar la sesión:', err);
    }
  }
}
