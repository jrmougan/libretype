/**
 * Qué se está practicando ahora mismo, sea del temario o no. Convierte todas las
 * fuentes en la misma forma, para que la vista tenga un solo `<Drill>` y una sola
 * manera de anotar un intento.
 */
import type { Layout } from '../keyboard/layouts';
import type { EjercicioRefuerzo } from '../refuerzo';
import { objetivoLeccion } from '../storage/objetivos';
import { catalogo as catalogoApp, type Catalogo } from './catalogo';
import { tramoDe } from './colocacion';
import { explicacionFluidez } from './fluidez';
import { esIdPropio, ID_CALENTAMIENTO, ID_FLUIDEZ, ID_PRACTICA_CONTINUA, ID_REFUERZO, ID_REFUERZO_SUELTO, ID_TEXTO_PROPIO } from './ids';
import { activas, problemasDeTexto, type LeccionPropia } from './personalizadas';

export interface Ejercicio {
  /** Cambia cuando hay que volver a montar la práctica desde cero. */
  clave: string;
  /** Lo que se guarda en la columna `leccion` del histórico. */
  idSesion: string;
  titulo: string;
  texto: string;
  explicacion: string;
  /** Vacío si el dato no aplica: solo lo tiene lo que sigue el temario. */
  cobertura: string;
  /** El idioma al que se refiere la cobertura; vacío si no hay cobertura. */
  idioma: string;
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
  | { tipo: 'continua'; hasta: string; texto: string; intento: number }
  /** Una tanda de fluidez. `referencia` es el ritmo de las tandas anteriores, o null. */
  | { tipo: 'fluidez'; texto: string; intento: number; referencia: number | null }
  /** Un tramo de la prueba de colocación: palabras de esa lección. `tramo` empieza en 1. */
  | { tipo: 'colocacion'; id: string; tramo: number }
  | { tipo: 'libre'; texto: string; intento: number };

/** En español el separador decimal es la coma, no el punto. */
export const formatearPct = (n: number): string =>
  n.toLocaleString('es-ES', { maximumFractionDigits: 1 });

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
        cobertura: '',
        idioma: '',
      };
    case 'calentamiento':
      return {
        clave: `calentamiento:${s.id}:${s.texto}`,
        idSesion: ID_CALENTAMIENTO,
        titulo: (catalogo.leccion(s.id) ?? catalogo.primera).title,
        texto: s.texto,
        explicacion: 'Un calentamiento corto para que los dedos conozcan las teclas. Aquí no se mide nada.',
        cobertura: '',
        idioma: '',
      };
    case 'continua': {
      const hasta = catalogo.leccion(s.hasta) ?? catalogo.primera;
      return {
        clave: `continua:${s.intento}`,
        idSesion: ID_PRACTICA_CONTINUA,
        titulo: 'Práctica continua',
        texto: s.texto,
        explicacion: `Vocabulario acumulado hasta la lección ${catalogo.indiceEnCurso(hasta.id) + 1}: ${hasta.title}.`,
        cobertura: formatearPct(hasta.cobertura),
        idioma: catalogo.cursoDe(hasta.id)?.idioma ?? '',
      };
    }
    case 'fluidez':
      return {
        clave: `fluidez:${s.intento}`,
        idSesion: ID_FLUIDEZ,
        titulo: 'Fluidez',
        texto: s.texto,
        explicacion: explicacionFluidez(s.referencia),
        cobertura: '',
        idioma: '',
      };
    case 'colocacion': {
      const leccion = catalogo.leccion(s.id) ?? catalogo.primera;
      return {
        clave: `colocacion:${leccion.id}`,
        // Una sesión normal de esa lección: es lo que la abre, sin mecanismo aparte.
        idSesion: leccion.id,
        titulo: `Prueba de colocación · ${leccion.title}`,
        texto: tramoDe(leccion),
        explicacion: `Tramo ${s.tramo}: palabras de la lección «${leccion.title}». Sin prisa: aquí no cuenta la velocidad.`,
        cobertura: '',
        idioma: '',
      };
    }
    case 'libre':
      return {
        clave: `libre:${s.intento}`,
        idSesion: ID_TEXTO_PROPIO,
        titulo: 'Texto propio',
        texto: s.texto,
        explicacion: 'Práctica libre con tu propio texto.',
        cobertura: '',
        idioma: '',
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
            cobertura: '',
            idioma: '',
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
        cobertura: formatearPct(leccion.cobertura),
        idioma: catalogo.cursoDe(leccion.id)?.idioma ?? '',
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
