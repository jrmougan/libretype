/**
 * Punto único de consulta del temario: qué lecciones hay, cuál sigue a cuál, qué
 * está desbloqueado y qué alfabeto se ha visto.
 *
 * Los datos están en `cursos/`. Ningún módulo debería recorrer un array de
 * lecciones concreto: al añadir un curso, el array deja de ser «el temario», y
 * cada sitio que lo dé por hecho se queda mirando solo una parte.
 *
 * Las lecciones que escribe el alumno no están aquí a propósito: son datos suyos
 * que se cargan del almacén (`personalizadas.ts`). Que no pasen por el catálogo es
 * lo que garantiza que no desbloqueen nada ni entren en objetivos, repaso o
 * dificultad, porque todo eso solo sabe preguntar al catálogo.
 */
import { CURSOS } from './cursos';
import { IDS_RESERVADOS, PREFIJO_PROPIA } from './ids';
import type { Curso, Lesson } from './tipos';

/** Un tramo del camino ya resuelto. `titulo` es `null` si el curso no tiene etapas. */
export interface TramoCurso {
  titulo: string | null;
  lecciones: readonly Lesson[];
}

/** Los signos que rodean a una palabra y no son parte de ella. */
const SIGNOS = /[.,:;¿?¡!"()]/g;

/**
 * Las palabras de un texto que se pueden sacar de su frase. Las que abren oración se
 * quedan fuera: su mayúscula es de la frase, y sueltas («Espera», «Dónde») están mal
 * escritas. No se pasan a minúscula porque la que abre puede ser un nombre propio. Un
 * texto sin signos es una lista, no una oración, y ahí la mayúscula sí es de la palabra.
 */
function palabrasSueltas(texto: string): string[] {
  const trozos = texto.split(' ');
  const esLista = texto.replace(SIGNOS, '') === texto;
  return trozos
    .filter((w, i) => {
      const abre = i === 0 || /[.?!][")]*$/.test(trozos[i - 1]) || /^[¿¡"(]/.test(w);
      return esLista || !abre || !/^\P{L}*\p{Lu}/u.test(w);
    })
    .map((w) => w.replace(SIGNOS, ''))
    // Lo que aún lleve un signo por dentro («Madrid-Toledo», un correo, «3/10»)
    // no es una palabra suelta que se pueda sacar de su frase.
    .filter((w) => w.length >= 2 && /^[\p{L}\p{N}]+$/u.test(w));
}

/** Con menos palabras que estas en el repaso, dos frases; desde aquí, tres. */
const PALABRAS_TRES_FRASES = 20;

export interface Catalogo {
  readonly cursos: readonly Curso[];
  /** El curso que se ofrece primero. */
  readonly principal: Curso;
  /** Todas las lecciones de todos los cursos, en orden. */
  readonly lecciones: readonly Lesson[];
  readonly primera: Lesson;
  leccion(id: string): Lesson | undefined;
  tiene(id: string): boolean;
  cursoDe(id: string): Curso | undefined;
  /** Posición dentro de su curso, o -1 si no es del catálogo. */
  indiceEnCurso(id: string): number;
  /** La que le sigue dentro de su curso; undefined al final o si no existe. */
  siguiente(id: string): Lesson | undefined;
  /** Índice de la última lección abierta de un curso, según lo ya superado. */
  nivelDesbloqueado(superadas: Iterable<string>, cursoId?: string): number;
  estaDesbloqueada(id: string, superadas: Iterable<string>): boolean;
  /** La lección más avanzada abierta de un curso: donde está el alumno. */
  ultimaDisponible(superadas: Iterable<string>, cursoId?: string): Lesson;
  /**
   * Qué lección toca: la última en la que se estuvo, si está abierta y sin superar; si
   * no, la más avanzada disponible de ese curso. `null` si el curso está completo.
   */
  queToca(superadas: ReadonlySet<string>, ultima?: string): Lesson | null;
  /** Las lecciones de un curso repartidas en sus etapas, sin perder ninguna. */
  etapas(cursoId?: string): TramoCurso[];
  /** Teclas vistas en su curso hasta esta lección, incluidas las suyas. */
  alfabetoHasta(id: string): Set<string>;
  /** Palabras reales escribibles con ese alfabeto. */
  vocabularioHasta(id: string): string[];
  /**
   * Un texto para repasar todo lo visto hasta esa lección: palabras sueltas y, si alguna
   * de esas lecciones trae `frases`, dos o tres enteras entre ellas. Los signos solo se
   * repasan ahí, porque una palabra suelta no lleva ninguno.
   */
  textoPractica(id: string, palabras?: number, azar?: () => number): string;
}

export function crearCatalogo(cursos: readonly Curso[]): Catalogo {
  if (cursos.length === 0 || cursos.some((c) => c.lecciones.length === 0)) {
    throw new Error('Un catálogo necesita al menos un curso y cada curso al menos una lección.');
  }

  const porId = new Map<string, { leccion: Lesson; curso: Curso; indice: number }>();
  const cursoIds = new Set<string>();
  for (const curso of cursos) {
    if (cursoIds.has(curso.id)) throw new Error(`Curso repetido: ${curso.id}`);
    cursoIds.add(curso.id);
    curso.lecciones.forEach((leccion, indice) => {
      // El identificador es lo que guarda cada fila del histórico. Si dos cursos
      // lo comparten, los intentos de uno cuentan como logros del otro.
      if (porId.has(leccion.id)) throw new Error(`Lección repetida: ${leccion.id}`);
      if (IDS_RESERVADOS.has(leccion.id) || leccion.id.startsWith(PREFIJO_PROPIA)) {
        throw new Error(`Identificador reservado: ${leccion.id}`);
      }
      porId.set(leccion.id, { leccion, curso, indice });
    });
    // Una etapa que apunta a otra parte dejaría lecciones fuera del camino.
    let previo = -1;
    for (const etapa of curso.etapas ?? []) {
      const indice = curso.lecciones.findIndex((l) => l.id === etapa.desde);
      if (indice <= previo) throw new Error(`Etapa fuera de sitio en ${curso.id}: ${etapa.titulo}`);
      previo = indice;
    }
  }

  const principal = cursos[0];
  const cursoPorId = (id?: string): Curso => cursos.find((c) => c.id === id) ?? principal;

  function nivelDesbloqueado(superadas: Iterable<string>, cursoId?: string): number {
    const hechas = new Set(superadas);
    const { lecciones } = cursoPorId(cursoId);
    let max = 0;
    for (let i = 0; i < lecciones.length; i++) {
      if (!hechas.has(lecciones[i].id)) break;
      max = Math.min(lecciones.length - 1, i + 1);
    }
    return max;
  }

  function alfabetoHasta(id: string): Set<string> {
    const s = new Set<string>();
    const entrada = porId.get(id);
    if (!entrada) return s;
    for (let i = 0; i <= entrada.indice; i++) {
      for (const ch of entrada.curso.lecciones[i].nuevas) s.add(ch);
    }
    return s;
  }

  function vocabularioHasta(id: string): string[] {
    const entrada = porId.get(id);
    if (!entrada) return [];
    const permitidas = alfabetoHasta(id);
    const deLecciones = entrada.curso.lecciones.slice(0, entrada.indice + 1)
      .flatMap((l) => palabrasSueltas(l.text));
    const todas = [...new Set([...deLecciones, ...(entrada.curso.vocabulario ?? [])])];
    const validas = todas.filter((w) => [...w].every((ch) => permitidas.has(ch)));
    return validas.length > 0 ? validas : entrada.leccion.text.split(' ');
  }

  /** Frases enteras para el repaso, cada una de una lección distinta mientras se pueda. */
  function frasesDeRepaso(id: string, cantidad: number, azar: () => number): string[] {
    const entrada = porId.get(id);
    if (!entrada) return [];
    const conFrases = entrada.curso.lecciones.slice(0, entrada.indice + 1)
      .map((l) => l.frases ?? [])
      .filter((f) => f.length > 0);
    const cuantas = cantidad < PALABRAS_TRES_FRASES ? 2 : 3;
    // Que entre todas no se coman el texto: lo demás son palabras sueltas.
    const tope = Math.ceil((cantidad * 0.8) / cuantas);
    const largo = (f: string) => f.split(' ').length;
    const elegidas: string[] = [];
    let turno: (readonly string[])[] = [];
    while (elegidas.length < cuantas) {
      const libres = conFrases.filter((fs) => fs.some((f) => !elegidas.includes(f)));
      if (libres.length === 0) break;
      turno = turno.filter((fs) => libres.includes(fs));
      if (turno.length === 0) turno = libres;
      const fuente = turno[Math.floor(azar() * turno.length)];
      turno = turno.filter((fs) => fs !== fuente);
      const sinUsar = fuente.filter((f) => !elegidas.includes(f));
      const minimo = Math.min(...sinUsar.map(largo));
      const caben = sinUsar.filter((f) => largo(f) <= Math.max(tope, minimo));
      elegidas.push(caben[Math.floor(azar() * caben.length)]);
    }
    return elegidas;
  }

  function ultimaDisponible(superadas: Iterable<string>, cursoId?: string): Lesson {
    return cursoPorId(cursoId).lecciones[nivelDesbloqueado(superadas, cursoId)];
  }

  function estaDesbloqueada(id: string, superadas: Iterable<string>): boolean {
    const entrada = porId.get(id);
    return entrada !== undefined
      && entrada.indice <= nivelDesbloqueado(superadas, entrada.curso.id);
  }

  return {
    cursos,
    principal,
    lecciones: cursos.flatMap((c) => c.lecciones),
    primera: principal.lecciones[0],
    leccion: (id) => porId.get(id)?.leccion,
    tiene: (id) => porId.has(id),
    cursoDe: (id) => porId.get(id)?.curso,
    indiceEnCurso: (id) => porId.get(id)?.indice ?? -1,
    siguiente(id) {
      const entrada = porId.get(id);
      return entrada?.curso.lecciones[entrada.indice + 1];
    },
    nivelDesbloqueado,
    estaDesbloqueada,
    ultimaDisponible,
    queToca(superadas, ultima) {
      const actual = ultima === undefined ? undefined : porId.get(ultima);
      if (actual && !superadas.has(actual.leccion.id) && estaDesbloqueada(actual.leccion.id, superadas)) {
        return actual.leccion;
      }
      const avanzada = ultimaDisponible(superadas, actual?.curso.id);
      return superadas.has(avanzada.id) ? null : avanzada;
    },
    etapas(cursoId) {
      const { lecciones, etapas = [] } = cursoPorId(cursoId);
      const cortes = etapas.map((e) => lecciones.findIndex((l) => l.id === e.desde));
      const tramos: TramoCurso[] = etapas.map((e, i) => (
        { titulo: e.titulo, lecciones: lecciones.slice(cortes[i], cortes[i + 1]) }
      ));
      // Lo que quede por delante de la primera etapa, o el curso entero si no tiene.
      const sueltas = lecciones.slice(0, cortes[0]);
      return sueltas.length > 0 ? [{ titulo: null, lecciones: sueltas }, ...tramos] : tramos;
    },
    alfabetoHasta,
    vocabularioHasta,
    textoPractica(id, cantidad = 20, azar = Math.random) {
      const palabras = vocabularioHasta(id);
      const frases = frasesDeRepaso(id, cantidad, azar);
      const enFrases = frases.reduce((n, f) => n + f.split(' ').length, 0);
      // Al menos una palabra antes, entre medias y después de las frases.
      const sueltas = frases.length === 0 ? cantidad : Math.max(cantidad - enFrases, frases.length + 1);
      const elegidas: string[] = [];
      let anterior = '';
      let puestas = 0;
      for (let i = 0; i < sueltas; i++) {
        // Las frases, repartidas a intervalos iguales entre las palabras.
        if (puestas < frases.length && i === Math.round(((puestas + 1) * sueltas) / (frases.length + 1))) {
          elegidas.push(frases[puestas++]);
        }
        const opciones = palabras.filter((p) => p !== anterior);
        const palabra = opciones[Math.floor(azar() * opciones.length)] ?? palabras[0];
        elegidas.push(palabra);
        anterior = palabra;
      }
      return elegidas.join(' ');
    },
  };
}

/** El catálogo de la aplicación. */
export const catalogo: Catalogo = crearCatalogo(CURSOS);
