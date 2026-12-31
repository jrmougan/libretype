/**
 * Qué se dice al terminar un ejercicio y qué se ofrece después.
 *
 * Es una función pura porque cada pieza por su lado era correcta y juntas se
 * contradecían: el mismo diálogo decía «0% de precisión», «con un poco más de
 * práctica» y «lección superada». Aquí se decide **un caso**, y de él salen el mensaje,
 * el botón principal y, como mucho, un mensaje secundario.
 *
 * El criterio no vive aquí: si se supera lo dice `objetivos.ts`; si es récord,
 * `progreso.ts`; si una tecla se domina, `dominio.ts`.
 */
import { clavesDe, enumerar, esTecla, nombreClave, nombreTecla, type TeclaConFallos } from './fallos';
import type { Resultado } from './intento.svelte';
import type { Layout } from './keyboard/layouts';
import { traeFrases } from './lecciones/ejercicio';
import { nombreModo, type Modo } from './lecciones/modos';
import { teclasNuevas, type TeclaNueva } from './lecciones/teclas-nuevas';
import type { Lesson } from './lecciones/tipos';
import type { Tono } from './preferencias';
import { alcanzaObjetivo, OBJETIVO_PENDIENTE, OBJETIVO_PENDIENTE_ULTIMA } from './storage/objetivos';
import { vozDe } from './voz';

export type Caso =
  /** Del temario, según cómo haya ido. */
  | 'superada' | 'marca' | 'repetida' | 'ya-superada' | 'pendiente' | 'alfabeto' | 'temario'
  /** Fuera del temario: ni objetivos ni desbloqueos. */
  | 'propia' | 'refuerzo' | 'continua' | 'fluidez' | 'propio';

/** A dónde lleva cada botón; cómo se llega es cosa de `App`. */
export type Destino =
  | 'siguiente' | 'repetir' | 'refuerzo' | 'volver' | 'otro' | 'lecciones'
  | 'continua' | 'fluidez' | 'propio' | 'inicio';

export interface Boton {
  destino: Destino;
  texto: string;
}

export interface Secundario {
  tipo: 'logro' | 'costaron' | 'repaso';
  texto: string;
}

/** La lección del temario que se acaba de hacer y dónde cae en su curso. */
export interface EnTemario {
  leccion: Lesson;
  /** La que se puede abrir ahora mismo, si la hay. */
  siguiente: Lesson | null;
  esUltima: boolean;
  /** Es la última que estrena letras. */
  finAlfabeto: boolean;
  /** «español», para «palabras del español». */
  idioma: string;
  /** Intentos seguidos por debajo del objetivo, contando este. */
  seguidosSinLlegar: number;
}

export type VolverA = 'leccion' | 'toca' | Exclude<Modo, 'gestionar'>;

export interface DatosResultado {
  modo: 'leccion' | 'propia' | 'refuerzo' | 'continua' | 'fluidez' | 'propio';
  resultado: Resultado;
  /** Lo que se ha tecleado: de ahí sale si eran letras o también signos. */
  texto: string;
  tono: Tono | null;
  layout: Layout;
  /** Solo con `modo: 'leccion'`. */
  temario?: EnTemario;
  /** Lo que practicaría el refuerzo corto, por su clave; vacío si no se puede preparar. */
  refuerzo?: readonly string[];
  /**
   * Con `modo: 'refuerzo'`, a dónde se vuelve: la lección o el modo de donde salió, o la
   * lección que toca si se vino de Progreso.
   */
  volverA?: VolverA;
  /** Hay lecciones superadas hace tiempo que piden repaso. */
  repaso?: boolean;
  /** La tanda de fluidez frente al ritmo propio, ya redactada. */
  valoracion?: string;
  /** Las teclas dominadas pasan a un punto; con la ayuda «siempre visible», no. */
  conPuntos?: boolean;
}

export interface VistaResultado {
  caso: Caso;
  /** Fin del alfabeto o del temario: se dice más grande. */
  cierre: boolean;
  record: boolean;
  titulo: string;
  detalle: string[];
  /** La frase del objetivo, que lleva el umbral y quita presión a la vez. */
  objetivo: string | null;
  /** Lo que se acaba de aprender, para dibujarlo. */
  teclas: TeclaNueva[];
  /** Algo de lo que estrena ha costado: no se puede decir que ya se ha aprendido. */
  costoLoNuevo: boolean;
  secundario: Secundario | null;
  principal: Boton;
  otros: Boton[];
}

const FUERA_DEL_TEMARIO = {
  propio: 'Puedes repetirlo o practicar con otro.',
  propia: 'La tienes en «Tus lecciones» siempre que quieras.',
} as const;

/** El camino de vuelta de un refuerzo: el botón dice a dónde lleva de verdad. */
function vueltaDe(a: VolverA = 'leccion'): { boton: string; detalle: string } {
  if (a === 'leccion') {
    return { boton: 'Volver a la lección', detalle: 'Ya puedes volver a la lección y ver cómo te salen en su texto.' };
  }
  if (a === 'toca') {
    return { boton: 'Seguir con la lección', detalle: 'Ya puedes seguir con la lección y ver cómo te salen en su texto.' };
  }
  return { boton: `Volver a «${nombreModo(a)}»`, detalle: 'Ya puedes volver a lo que estabas practicando.' };
}

function casoDe(d: DatosResultado, bien: boolean): Caso {
  if (d.modo !== 'leccion' || !d.temario) return d.modo === 'leccion' ? 'propia' : d.modo;
  if (!bien) return d.resultado.superadaAntes ? 'ya-superada' : 'pendiente';
  if (d.resultado.superadaAntes) return d.resultado.record ? 'marca' : 'repetida';
  return d.temario.esUltima ? 'temario' : d.temario.finAlfabeto ? 'alfabeto' : 'superada';
}

/**
 * La cobertura dicha como se cuenta en voz alta. Redondea a decenas, y en las puntas
 * no: «0 de cada 10» o «10 de cada 10» serían falsos.
 */
export function fraseCobertura(pct: number, idioma: string): string | null {
  if (pct <= 0 || pct >= 100) return null;
  const decenas = Math.round(pct / 10);
  const cuantas = pct < 10 ? `más o menos una de cada ${Math.round(100 / pct / 5) * 5} palabras`
    : decenas >= 10 ? 'casi todas las palabras'
    : decenas === 1 ? 'más o menos una de cada 10 palabras'
    : `unas ${decenas} de cada 10 palabras`;
  return `Ya puedes escribir ${cuantas} del ${idioma}.`;
}

const conMayuscula = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** Las que se quedan sin letra; las que llevan rótulo, como el espacio, no cambian nunca. */
function pasanAPunto(codigos: readonly string[], layout: Layout): string[] {
  const rotuladas = new Set(layout.rows.flat().filter((k) => k.label).map((k) => k.code));
  return codigos.filter((c) => !rotuladas.has(c));
}

/** Dice lo que se mide y lo que se va a ver: que alguien no mire no lo puede saber nadie. */
function logroDe(d: DatosResultado): Secundario | null {
  const codigos = pasanAPunto(d.resultado.dominadas, d.layout);
  if (codigos.length === 0) return null;
  // Pocas se nombran; muchas de golpe se cuentan, que una lista de ocho no se lee.
  const nombres = codigos.length <= 4
    ? conMayuscula(enumerar(codigos.map((c) => nombreTecla(c, d.layout)))) : `${codigos.length} teclas`;
  const varias = codigos.length > 1;
  const punto = d.conPuntos === false ? '.'
    : `: en el teclado verás un punto en su lugar.`;
  return { tipo: 'logro', texto: `${nombres} ya te ${varias ? 'salen' : 'sale'} con soltura${punto}` };
}

function costaronDe(teclas: readonly TeclaConFallos[], tono: Tono | null): Secundario | null {
  if (teclas.length === 0) return null;
  const voz = vozDe(tono);
  const cabeza = !teclas.every((t) => esTecla(t.code)) ? voz.loQueCosto
    : teclas.length > 1 ? voz.costaron : voz.costo;
  return { tipo: 'costaron', texto: `${cabeza} ${enumerar(teclas.map((t) => t.nombre))}. ${voz.costaronAnimo}` };
}

/** Ha costado algo de lo que enseña esta lección. */
function costoLoNuevo(d: DatosResultado): boolean {
  if (!d.temario) return false;
  const nuevas = clavesDe(d.temario.leccion.nuevas, d.layout);
  return d.resultado.costaron.some((t) => nuevas.has(t.code));
}

/**
 * Uno como mucho: por debajo del objetivo, qué practicar; por encima, qué se ha ganado.
 * Salvo si lo que ha costado es lo que estrena la lección: superada o no, y también en
 * los cierres, eso es lo que hay que saber antes de seguir.
 */
function secundarioDe(d: DatosResultado, caso: Caso, bien: boolean): Secundario | null {
  const costaron = costaronDe(d.resultado.costaron, d.tono);
  if (costaron && costoLoNuevo(d)) return costaron;
  if (caso === 'alfabeto' || caso === 'temario') return null;
  const logro = logroDe(d);
  if (caso === 'refuerzo') return logro;
  const repaso: Secundario | null = d.repaso && bien
    ? { tipo: 'repaso', texto: vozDe(d.tono).repaso } : null;
  return bien ? logro ?? costaron ?? repaso : costaron ?? logro;
}

/** Lo primero tras un intento flojo es algo cierto y bueno, si lo hay. */
function aciertosDe(d: DatosResultado): { titulo: string; detalle: string[] } {
  const { stats, espacios, mejor } = d.resultado;
  const n = Math.max(0, stats.correct - espacios);
  const que = /[^\p{L}\s]/u.test(d.texto) ? 'caracteres' : 'letras';
  const juego = d.tono === 'juego';
  return {
    // Con muy pocos, la cifra diría justo lo contrario de lo que se quiere decir.
    titulo: n < 10 ? vozDe(d.tono).final
      : juego ? `¡${n} ${que} a la primera!` : `Has escrito ${n} ${que} a la primera`,
    detalle: [
      // Contra uno mismo y solo si es verdad; si no, no se dice nada.
      ...(d.resultado.mejora ? ['Has acertado más que las otras veces.'] : []),
      ...(mejor ? [`${mejor.startsWith('la ') ? 'La' : 'Lo'} que mejor te sale: ${mejor}.`] : []),
    ],
  };
}

function mensajeDe(d: DatosResultado, caso: Caso): { titulo: string; detalle: string[] } {
  const voz = vozDe(d.tono);
  const idioma = d.temario?.idioma ?? '';
  const titulo = (t: string, ...detalle: (string | null | undefined)[]) => (
    { titulo: t, detalle: detalle.filter((x): x is string => Boolean(x)) }
  );
  switch (caso) {
    case 'superada': return titulo(voz.superada, fraseCobertura(d.temario!.leccion.cobertura, idioma));
    case 'marca': return titulo(voz.record, 'Y sin perder precisión.');
    case 'repetida': return titulo(voz.repetida, 'Puedes seguir, o volver a practicarla cuando quieras.');
    case 'ya-superada': return titulo(voz.yaSuperada, 'Puedes repetirla o seguir.');
    case 'pendiente': return aciertosDe(d);
    case 'alfabeto': return titulo(
      voz.alfabeto,
      `Con ellas puedes escribir cualquier palabra del ${idioma}: una nota, la lista de la compra, lo que quieras.`,
    );
    case 'temario': return titulo(
      voz.temario,
      `Ya sabes escribir en ${idioma} una carta, una fecha, un precio o un correo. Ahora lo que toca es usarlo.`,
    );
    case 'fluidez': return titulo(voz.fluidez, d.valoracion);
    case 'refuerzo': return titulo(voz.refuerzo, vueltaDe(d.volverA).detalle);
    case 'continua': return titulo(
      voz.continua,
      traeFrases(d.texto)
        ? 'Cada texto de repaso trae otras palabras y otras frases, con lo que ya conoces.'
        : 'Cada texto de repaso trae palabras distintas con las teclas que ya conoces.',
    );
    case 'propio': return titulo(voz.texto, FUERA_DEL_TEMARIO.propio);
    case 'propia': return titulo(d.resultado.record ? voz.record : voz.terminada, FUERA_DEL_TEMARIO.propia);
  }
}

/** El primero es el principal. Inicio cierra siempre: nunca hay un callejón. */
function botonesDe(d: DatosResultado, caso: Caso, bien: boolean, secundario: Secundario | null): Boton[] {
  const inicio: Boton = { destino: 'inicio', texto: 'Inicio' };
  const repetir: Boton = { destino: 'repetir', texto: vozDe(d.tono).repetir };
  const fluidez: Boton = { destino: 'fluidez', texto: nombreModo('fluidez') };
  const propio: Boton = { destino: 'propio', texto: nombreModo('propio') };
  const s = d.temario?.siguiente;
  const siguiente: Boton[] = s ? [{ destino: 'siguiente', texto: `Siguiente: ${s.title}` }] : [];
  // Solo si se acaba de decir qué costó, y con el nombre de lo que de verdad trae.
  const refuerzo: Boton[] = secundario?.tipo === 'costaron' && d.refuerzo?.length
    ? [{ destino: 'refuerzo', texto: `Practicar ${enumerar(d.refuerzo.map((c) => nombreClave(c, d.layout)))}` }]
    : [];
  const repaso: Boton[] = secundario?.tipo === 'repaso'
    ? [{ destino: 'continua', texto: nombreModo('continua') }] : [];

  switch (caso) {
    case 'alfabeto': return [...siguiente, ...refuerzo, fluidez, propio, inicio];
    // No hay siguiente, así que cabe repetirla: sin eso había que buscarla en el camino.
    case 'temario': return [fluidez, repetir, ...refuerzo, propio, inicio];
    case 'superada':
    case 'marca':
    case 'repetida':
      return [...(s ? siguiente : [fluidez]), repetir, ...refuerzo, ...repaso, inicio];
    case 'pendiente':
    case 'ya-superada':
      // A la segunda sin llegar, otra vez lo mismo no es lo que ayuda.
      return [
        ...((d.temario?.seguidosSinLlegar ?? 0) >= 2 ? [...refuerzo, repetir] : [repetir, ...refuerzo]),
        ...siguiente, inicio,
      ];
    case 'refuerzo': return [{ destino: 'volver', texto: vueltaDe(d.volverA).boton }, repetir, inicio];
    case 'fluidez': return [{ destino: 'otro', texto: 'Otra práctica' }, repetir, ...refuerzo, inicio];
    case 'continua':
    case 'propio':
    case 'propia': {
      const otro: Boton = caso === 'continua' ? { destino: 'otro', texto: 'Nuevo texto' }
        : caso === 'propio' ? { destino: 'otro', texto: 'Cambiar texto' }
        : { destino: 'lecciones', texto: nombreModo('gestionar') };
      return [...(bien ? [otro, repetir] : [repetir, otro]), ...refuerzo, inicio];
    }
  }
}

export function decidirResultado(d: DatosResultado): VistaResultado {
  const bien = alcanzaObjetivo(d.resultado.stats.accuracy);
  const caso = casoDe(d, bien);
  const secundario = secundarioDe(d, caso, bien);
  const [principal, ...otros] = botonesDe(d, caso, bien, secundario);
  const cierre = caso === 'alfabeto' || caso === 'temario';
  return {
    caso,
    cierre,
    record: d.resultado.record && (caso === 'marca' || caso === 'propia'),
    ...mensajeDe(d, caso),
    objetivo: caso !== 'pendiente' ? null
      : d.temario?.esUltima ? OBJETIVO_PENDIENTE_ULTIMA : OBJETIVO_PENDIENTE,
    teclas: d.temario && (caso === 'superada' || cierre) ? teclasNuevas(d.temario.leccion, d.layout) : [],
    costoLoNuevo: costoLoNuevo(d),
    secundario,
    principal,
    otros,
  };
}
