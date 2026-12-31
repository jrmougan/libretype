/**
 * Las formas de practicar que no son el temario: cómo se llaman y cuándo conviene
 * cada una. El nombre de Inicio y el título de la práctica salen de aquí, para que
 * quien pulsa «Coger soltura» no llegue a una pantalla que se llama de otra manera.
 */
export type Modo = 'continua' | 'fluidez' | 'propio' | 'gestionar';

export interface DatosModo {
  id: Modo;
  nombre: string;
  /** Cuándo conviene, en una frase. */
  cuando: string;
  icono: 'repasar' | 'soltura' | 'texto' | 'lecciones';
}

export const MODOS: readonly DatosModo[] = [
  {
    id: 'continua', nombre: 'Repasar lo aprendido', icono: 'repasar',
    cuando: 'Cuando quieras afianzar las teclas que ya conoces antes de seguir.',
  },
  {
    id: 'fluidez', nombre: 'Coger soltura', icono: 'soltura',
    cuando: 'Cuando ya aciertas y quieres que las palabras de siempre te salgan seguidas.',
  },
  {
    id: 'propio', nombre: 'Tu propio texto', icono: 'texto',
    cuando: 'Cuando tengas algo tuyo que escribir: una carta, una receta, un poema.',
  },
  {
    id: 'gestionar', nombre: 'Tus lecciones', icono: 'lecciones',
    cuando: 'Cuando quieras guardar un texto y volver a practicarlo otro día.',
  },
];

export const nombreModo = (id: Modo): string => MODOS.find((m) => m.id === id)!.nombre;
