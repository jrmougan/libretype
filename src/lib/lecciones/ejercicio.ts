/**
 * Qué se está practicando ahora mismo, sea del temario o no. Convierte todas las
 * fuentes en la misma forma, para que la vista tenga un solo `<Drill>` y una sola
 * manera de anotar un intento.
 */
import type { Layout } from '../keyboard/layouts';
import type { EjercicioRefuerzo } from '../refuerzo';
import { objetivoLeccion } from '../storage/objetivos';
import { catalogo as catalogoApp, type Catalogo } from './catalogo';
import type { Parte } from './colocacion';
import { explicacionFluidez } from './fluidez';
import { nombreModo } from './modos';
import { esIdPropio, ID_CALENTAMIENTO, ID_COLOCACION, ID_FLUIDEZ, ID_PRACTICA_CONTINUA, ID_REFUERZO, ID_REFUERZO_SUELTO, ID_TEXTO_PROPIO } from './ids';
import { activas, problemasDeTexto, type LeccionPropia } from './personalizadas';

export interface Ejercicio {
  /** Cambia cuando hay que volver a montar la práctica desde cero. */
  clave: string;
  /** Lo que se guarda en la columna `leccion` del histórico. */
  idSesion: string;
  titulo: string;
  texto: string;
  explicacion: string;
}

export type Seleccion =
  /**
   * `texto` es el del intento cuando no es el revisado a mano (ver `generador.ts`),
   * e `intento` cambia con él para volver a montar la práctica. Solo valen para el
   * temario: una lección del alumno es siempre su texto.
   */
  | { tipo: 'leccion'; id: string; texto?: string | null; intento?: number }
  /** Las teclas nuevas de esa lección, antes de su texto (`calentamiento.ts`). */
  | { tipo: 'calentamiento'; id: string; texto: string }
  | { tipo: 'refuerzo'; ejercicio: EjercicioRefuerzo }
  | { tipo: 'continua'; texto: string; intento: number }
  /** Coger soltura. `referencia` es el ritmo de las prácticas anteriores, o null. */
  | { tipo: 'fluidez'; texto: string; intento: number; referencia: number | null }
  /** Una parte de «Busca tu punto de partida». `numero` empieza en 1. */
  | { tipo: 'colocacion'; parte: Parte; numero: number; total: number; repetida: boolean }
  | { tipo: 'libre'; texto: string; intento: number };

/** El repaso lleva oraciones en cuanto se ha enseñado a acabarlas. */
export const traeFrases = (texto: string): boolean => /[.?!]/.test(texto);

const SIN_DESCRIPCION = 'Una lección tuya, para practicar a tu ritmo.';

export function ejercicioDe(
  s: Seleccion,
  propias: readonly LeccionPropia[],
  catalogo: Catalogo = catalogoApp,
): Ejercicio {
  switch (s.tipo) {
    case 'refuerzo':
      return {
        clave: `refuerzo:${s.ejercicio.text}`,
        idSesion: s.ejercicio.suelto ? ID_REFUERZO_SUELTO : ID_REFUERZO,
        titulo: s.ejercicio.titulo,
        texto: s.ejercicio.text,
        explicacion: s.ejercicio.focus,
      };
    case 'calentamiento':
      return {
        clave: `calentamiento:${s.id}:${s.texto}`,
        idSesion: ID_CALENTAMIENTO,
        titulo: (catalogo.leccion(s.id) ?? catalogo.primera).title,
        texto: s.texto,
        explicacion: 'Un calentamiento corto para que los dedos conozcan las teclas. Aquí no se mide nada.',
      };
    case 'continua':
      return {
        clave: `continua:${s.intento}`,
        idSesion: ID_PRACTICA_CONTINUA,
        titulo: nombreModo('continua'),
        texto: s.texto,
        // Antes de «Puntuación» no hay frases que repasar: se dice lo que trae este texto.
        explicacion: traeFrases(s.texto)
          ? 'Palabras y alguna frase entera, con lo que ya conoces.'
          : 'Palabras mezcladas con las teclas que ya conoces.',
      };
    case 'fluidez':
      return {
        clave: `fluidez:${s.intento}`,
        idSesion: ID_FLUIDEZ,
        titulo: nombreModo('fluidez'),
        texto: s.texto,
        explicacion: explicacionFluidez(s.referencia),
      };
    case 'colocacion':
      return {
        clave: `colocacion:${s.numero}:${s.repetida ? 2 : 1}`,
        // No llega al histórico: al superarla se guarda una sesión por lección cubierta.
        idSesion: ID_COLOCACION,
        // En el título y no solo en la explicación, que con la letra grande se pliega.
        // Con espacios duros: ahí parte en dos líneas, y «Parte» no se separa de su número.
        titulo: `Busca tu punto de partida · Parte\u00a0${s.numero}\u00a0de\u00a0${s.total}`,
        texto: s.parte.texto,
        explicacion: `${s.parte.titulo}. Escribe sin prisa: aquí no cuenta la velocidad.`,
      };
    case 'libre':
      return {
        clave: `libre:${s.intento}`,
        idSesion: ID_TEXTO_PROPIO,
        titulo: nombreModo('propio'),
        texto: s.texto,
        explicacion: 'Escribes tu propio texto, a tu ritmo.',
      };
    case 'leccion': {
      if (esIdPropio(s.id)) {
        const propia = propias.find((l) => l.id === s.id && l.borradaEn === null);
        if (propia) {
          return {
            // Con la fecha: si se edita mientras está abierta, cambia lo que se teclea.
            clave: `${propia.id}:${propia.actualizadaEn}`,
            idSesion: propia.id,
            titulo: propia.titulo,
            texto: propia.texto,
            explicacion: propia.descripcion || SIN_DESCRIPCION,
          };
        }
      }
      const leccion = catalogo.leccion(s.id) ?? catalogo.primera;
      const generado = catalogo.tiene(s.id) && s.texto ? s.texto : null;
      return {
        clave: generado === null ? leccion.id : `${leccion.id}#${s.intento ?? 0}`,
        idSesion: leccion.id,
        titulo: leccion.title,
        texto: generado ?? leccion.text,
        explicacion: objetivoLeccion(leccion.focus),
      };
    }
  }
}

/** Una personalizada se puede abrir si existe y su texto se puede teclear aquí. */
export function propiaPracticable(
  id: string,
  propias: readonly LeccionPropia[],
  layout: Layout,
): boolean {
  const l = activas(propias).find((x) => x.id === id);
  return l !== undefined && problemasDeTexto(l.texto, layout).length === 0;
}

/**
 * Hasta qué lección llegan «Repasar lo aprendido» y «Coger soltura»: la última que ya se
 * ha hecho, no la que toca, que aún no ha enseñado sus teclas a nadie. La primera, si no
 * hay ninguna. `practicadas` son las que tienen alguna sesión, superada o no.
 */
export function ultimaConocida(
  practicadas: ReadonlySet<string>,
  superadas: ReadonlySet<string>,
  cursoId?: string,
  catalogo: Catalogo = catalogoApp,
): string {
  const curso = catalogo.cursos.find((c) => c.id === cursoId) ?? catalogo.principal;
  // Con un histórico antiguo puede haber alguna practicada y aún cerrada: no se ofrece.
  return (curso.lecciones.findLast(
    (l) => practicadas.has(l.id) && catalogo.estaDesbloqueada(l.id, superadas),
  ) ?? curso.lecciones[0]).id;
}

/**
 * Por dónde seguir al abrir, o cuando la lección actual deja de existir. Nunca
 * deja al alumno en algo que no puede abrir: una personalizada borrada o una
 * lección bloqueada caen a la más avanzada que tenga abierta.
 */
export function resolverLeccion(
  guardada: string | undefined,
  superadas: ReadonlySet<string>,
  propias: readonly LeccionPropia[],
  layout: Layout,
  catalogo: Catalogo = catalogoApp,
): string {
  if (guardada !== undefined) {
    if (esIdPropio(guardada) && propiaPracticable(guardada, propias, layout)) return guardada;
    if (catalogo.estaDesbloqueada(guardada, superadas)) return guardada;
  }
  const curso = guardada === undefined ? undefined : catalogo.cursoDe(guardada)?.id;
  return catalogo.ultimaDisponible(superadas, curso).id;
}
