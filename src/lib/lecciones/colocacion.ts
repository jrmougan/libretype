/**
 * «Busca tu punto de partida»: la prueba para quien ya escribe algo.
 *
 * Empezar por la fila de reposo cuando ya sabes escribir con varios dedos aburre y hace
 * abandonar. La prueba recorre el curso en pocas partes, cada una con un texto escrito a
 * mano que toca todo lo que estrenan sus lecciones (`Curso.colocacion`). Un curso que no
 * las traiga tiene una parte por lección, con unas palabras de su propio texto.
 *
 * Se ofrece a quien la elija desde Inicio, **nunca por edad**: no hay pregunta sobre
 * quién eres, solo una opción para quien crea que ya sabe.
 *
 * **No cambia el esquema ni inventa un mecanismo de desbloqueo.** Superar una parte
 * guarda una sesión normal por cada lección que cubre y que no estuviera ya superada, y
 * es el catálogo de siempre quien abre las lecciones. Lo tecleado se **reparte** entre
 * ellas, así que los totales de tiempo y de caracteres siguen siendo los de verdad.
 *
 * Coste asumido: esas sesiones no se anuncian como récord, pero sí quedan como la marca
 * de su lección y cuentan para la mejor marca global. Es una velocidad real, de un texto
 * con las teclas de esa lección. Para excluirlas habría que señalar en cada fila de dónde
 * viene, y eso es una columna nueva: poner la velocidad a cero sería mentir en el dato.
 */
import { leccionesSuperadas } from '../storage/objetivos';
import type { Sesion } from '../storage/progreso';
import { catalogo as catalogoApp, type Catalogo } from './catalogo';
import type { Curso, Lesson } from './tipos';

/** Palabras por lección, en un curso sin textos de colocación: lo bastante para medir, lo bastante corto para no cansar. */
export const PALABRAS_POR_TRAMO = 6;

/**
 * El tramo de una lección: unas pocas palabras seguidas de su propio texto. De
 * todas las ventanas posibles, la que más teclas nuevas de la lección toca (la
 * primera, si empatan): un tramo sin nada de lo que la lección estrena la abriría
 * sin demostrar nada, y en los textos seguidos los signos nuevos no están al
 * principio.
 */
export function tramoDe(leccion: Lesson, palabras = PALABRAS_POR_TRAMO): string {
  const todas = leccion.text.split(' ');
  const nuevas = new Set(leccion.nuevas);
  let mejor = 0;
  let mejorPuntos = -1;
  for (let i = 0; i + palabras <= Math.max(todas.length, palabras); i++) {
    const ventana = todas.slice(i, i + palabras).join(' ');
    const puntos = new Set([...ventana].filter((c) => nuevas.has(c))).size;
    if (puntos > mejorPuntos) { mejor = i; mejorPuntos = puntos; }
  }
  return todas.slice(mejor, mejor + palabras).join(' ');
}

/** Una parte ya resuelta: qué se teclea y qué lecciones cubre. */
export interface Parte {
  titulo: string;
  texto: string;
  /** Identificadores de sus lecciones, en orden. */
  lecciones: readonly string[];
}

export function partesDe(curso: Curso): Parte[] {
  if (!curso.colocacion) {
    return curso.lecciones.map((l) => ({ titulo: l.title, texto: tramoDe(l), lecciones: [l.id] }));
  }
  let desde = 0;
  return curso.colocacion.map((p) => {
    const fin = curso.lecciones.findIndex((l) => l.id === p.hasta) + 1;
    const lecciones = curso.lecciones.slice(desde, fin).map((l) => l.id);
    desde = fin;
    return { titulo: p.titulo, texto: p.texto, lecciones };
  });
}

/**
 * Por dónde empieza la prueba: la primera parte con alguna lección sin superar. `null` si
 * no queda ninguna: no hay nada que colocar.
 */
export function primeraParte(partes: readonly Parte[], superadas: ReadonlySet<string>): number | null {
  const i = partes.findIndex((p) => p.lecciones.some((id) => !superadas.has(id)));
  return i < 0 ? null : i;
}

export interface Colocacion {
  /** 'otra' ofrece repetir la parte que ha costado, una sola vez. */
  fase: 'antes' | 'parte' | 'otra' | 'fin';
  partes: readonly Parte[];
  /** Índice de la parte en curso. */
  actual: number;
  /** La parte en curso ya se está repitiendo. */
  repetida: boolean;
  /** Se ha superado alguna parte en esta prueba. */
  avanza: boolean;
}

/** La prueba sin empezar, o `null` si en ese curso ya está todo superado. */
export function prepararColocacion(
  superadas: ReadonlySet<string>,
  cursoId?: string,
  catalogo: Catalogo = catalogoApp,
): Colocacion | null {
  const partes = partesDe(catalogo.cursos.find((c) => c.id === cursoId) ?? catalogo.principal);
  const actual = primeraParte(partes, superadas);
  return actual === null ? null : { fase: 'antes', partes, actual, repetida: false, avanza: false };
}

/** Reparte un entero en `n` trozos que suman exactamente lo mismo. */
const repartir = (total: number, n: number): number[] =>
  Array.from({ length: n }, (_, i) => Math.floor((total * (i + 1)) / n) - Math.floor((total * i) / n));

/**
 * Lo tecleado en una parte, repartido entre varias lecciones: la suma de caracteres,
 * aciertos y tiempo es la de lo tecleado. La velocidad y la precisión son las de la parte
 * entera, que es lo que se ha medido: con quince letras por lección, un fallo de más en
 * una o en otra no significaría nada.
 */
export function repartirSesion(hecha: Sesion, lecciones: readonly string[]): Sesion[] {
  const n = lecciones.length;
  const escritos = repartir(hecha.escritos, n);
  const fallos = repartir(hecha.escritos - hecha.aciertos, n);
  const ms = repartir(hecha.ms, n);
  return lecciones.map((leccion, i) => ({
    ...hecha, leccion, escritos: escritos[i], aciertos: escritos[i] - fallos[i], ms: ms[i],
  }));
}

/**
 * Qué pasa al terminar una parte y qué sesiones hay que guardar. Si está superada se le
 * pregunta a la misma función que decide los desbloqueos: la prueba no puede tener un
 * criterio propio. Una parte que cuesta no guarda nada: ni cierra lo abierto ni apunta
 * un mal resultado en lecciones que aún no se han visto.
 */
export function trasParte(
  c: Colocacion,
  hecha: Sesion,
  superadas: ReadonlySet<string>,
  catalogo: Catalogo = catalogoApp,
): { estado: Colocacion; sesiones: Sesion[] } {
  const pendientes = c.partes[c.actual].lecciones.filter((id) => !superadas.has(id));
  const sesiones = repartirSesion(hecha, pendientes);
  const ahora = leccionesSuperadas(sesiones, catalogo);
  if (!pendientes.every((id) => ahora.has(id))) {
    return { estado: { ...c, fase: c.repetida ? 'fin' : 'otra' }, sesiones: [] };
  }
  const siguiente = primeraParte(c.partes, new Set([...superadas, ...ahora]));
  return {
    estado: siguiente === null
      ? { ...c, fase: 'fin', avanza: true }
      : { ...c, fase: 'parte', actual: siguiente, repetida: false, avanza: true },
    sesiones,
  };
}
