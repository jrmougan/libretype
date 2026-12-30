/**
 * Lo que la aplicación recuerda de cada persona y no es progreso: si ya hizo la
 * lección cero, en qué paso la dejó y el último texto propio que escribió.
 *
 * Van por perfil, porque el texto de uno no se le puede enseñar a otro, y en
 * localStorage y no en el almacén, porque perderlos no pierde nada aprendido: como
 * mucho se vuelve a ver una pantalla. Por eso no están en la copia de seguridad.
 *
 * Como en `preferencias.ts`, lo que venga de disco se sanea: un valor corrupto cae al
 * de por defecto.
 */
import { PASOS } from './leccion-cero';

export interface Recuerdos {
  /**
   * `null` es que aún no la ha terminado ni se la ha saltado, y entonces se vuelve a
   * ella al abrir. Con cualquiera de los otros dos no se vuelve nunca sin pedirlo.
   */
  cero: 'hecha' | 'saltada' | null;
  /** Paso de la lección cero en el que iba, desde 0. */
  paso: number;
  textoPropio: string;
}

export const SIN_RECUERDOS: Readonly<Recuerdos> = { cero: null, paso: 0, textoPropio: '' };

/** Un libro pegado entero no puede llenar el disco del que viven las preferencias. */
export const MAX_TEXTO_RECORDADO = 20_000;

const clave = (perfil: number): string => `libretype.recuerdos.${perfil}`;

export function normalizarRecuerdos(crudo: unknown): Recuerdos {
  const o = (typeof crudo === 'object' && crudo !== null ? crudo : {}) as Record<string, unknown>;
  return {
    cero: o.cero === 'hecha' || o.cero === 'saltada' ? o.cero : null,
    paso: Number.isInteger(o.paso) && (o.paso as number) >= 0 && (o.paso as number) < PASOS.length
      ? (o.paso as number)
      : 0,
    textoPropio: typeof o.textoPropio === 'string' ? o.textoPropio.slice(0, MAX_TEXTO_RECORDADO) : '',
  };
}

export function cargarRecuerdos(perfil: number): Recuerdos {
  try {
    const crudo = localStorage.getItem(clave(perfil));
    return normalizarRecuerdos(crudo ? JSON.parse(crudo) : null);
  } catch {
    return { ...SIN_RECUERDOS };
  }
}

/** Cambia solo lo que se le da y devuelve cómo queda. */
export function recordar(perfil: number, cambios: Partial<Recuerdos>): Recuerdos {
  const r = normalizarRecuerdos({ ...cargarRecuerdos(perfil), ...cambios });
  try {
    localStorage.setItem(clave(perfil), JSON.stringify(r));
  } catch { /* modo privado o cuota llena: se sigue pudiendo practicar */ }
  return r;
}

/** «Borrar progreso»: se va el texto que practicaba, pero no vuelve a la lección cero. */
export function olvidarPractica(perfil: number): Recuerdos {
  return recordar(perfil, { textoPropio: '' });
}

/** Al borrar el perfil no queda nada suyo. */
export function olvidarPerfil(perfil: number): void {
  try {
    localStorage.removeItem(clave(perfil));
  } catch { /* sin almacenamiento tampoco había nada que borrar */ }
}
