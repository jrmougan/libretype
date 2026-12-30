/**
 * Una cosa, un nombre (ver «Glosario» en AGENTS.md). Lo mismo se llamaba texto, tanda,
 * tramo, sesión, intento o ejercicio según la pantalla, y algunas frases las entendía
 * solo quien había escrito el programa.
 */
import { describe, expect, it } from 'vitest';
import { nombreTecla } from './fallos';
import { ES_ISO } from './keyboard/layouts';
import { catalogo } from './lecciones/catalogo';
import { partesDe } from './lecciones/colocacion';
import { ejercicioDe } from './lecciones/ejercicio';
import { explicacionFluidez, valorarTanda } from './lecciones/fluidez';
import { MODOS } from './lecciones/modos';
import { generarRefuerzoDeTeclas } from './refuerzo';

const fuentes = {
  ...import.meta.glob<string>('../**/*.{ts,svelte}', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../*.{ts,svelte}', { query: '?raw', import: 'default', eager: true }),
};
/** El código sin comentarios: ahí sí se puede hablar de tandas y de tramos. */
const sinComentarios = (s: string): string =>
  s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
/** Lo que se lee de un componente: ni guion, ni estilos, ni etiquetas. */
const visible = (s: string): string =>
  sinComentarios(s).replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/\s+/g, ' ');

const RETIRADOS = /vocabulario acumulado|tanda limpia|refuerzo de teclas|práctica intensiva|prueba de colocación|ritmo de referencia/i;
/** Más estricto, donde el glosario ya está aplicado entero. */
const DE_PROGRAMADOR = /\b(tandas?|tramos?|sesión|sesiones|intentos?|ejercicios?|desbloque\p{L}*|acumulad[oa]s?|domina\p{L}*)\b/iu;

describe('glosario', () => {
  const deLaApp = Object.entries(fuentes).filter(([f]) => !/\.test\.ts$|\/pruebas\//.test(f));

  it('ningún texto de la interfaz usa los términos retirados', () => {
    // Si el patrón de ficheros dejara de encajar, esto pasaría en verde sin mirar nada.
    expect(deLaApp.map(([f]) => f)).toEqual(expect.arrayContaining(['../App.svelte', './refuerzo.ts']));
    const malos = deLaApp.filter(([, s]) => RETIRADOS.test(sinComentarios(s).replace(/\s+/g, ' '))).map(([f]) => f);
    expect(malos).toEqual([]);
  });

  it.each(['Inicio', 'Camino', 'LeccionesPropias', 'EditorTextoPropio', 'PruebaColocacion'])(
    '%s no habla como un programador', (nombre) => {
      const texto = visible(fuentes[`./components/${nombre}.svelte`]).replace(/\{[^{}]*\}/g, ' ');
      expect(texto.length).toBeGreaterThan(0);
      expect(texto).not.toMatch(DE_PROGRAMADOR);
    },
  );

  it('ni los títulos y explicaciones de ninguna forma de practicar', () => {
    const superadas = new Set(catalogo.lecciones.map((l) => l.id));
    const refuerzo = generarRefuerzoDeTeclas(
      [{ code: 'KeyE', fallos: 3 }, { code: 'KeyJ', fallos: 2 }], superadas)!;
    const suelto = generarRefuerzoDeTeclas([{ code: 'KeyK', fallos: 3 }])!;
    const partes = partesDe(catalogo.principal);
    const textos = [
      ejercicioDe({ tipo: 'continua', texto: 'la', intento: 1 }, []),
      ejercicioDe({ tipo: 'libre', texto: 'la', intento: 1 }, []),
      ejercicioDe({ tipo: 'fluidez', texto: 'la', intento: 1, referencia: null }, []),
      ejercicioDe({ tipo: 'refuerzo', ejercicio: refuerzo }, []),
      ejercicioDe({ tipo: 'refuerzo', ejercicio: suelto }, []),
      ...partes.map((parte, i) => ejercicioDe(
        { tipo: 'colocacion', parte, numero: i + 1, total: partes.length, repetida: false }, [])),
    ].flatMap((e) => [e.titulo, e.explicacion]);
    textos.push(
      explicacionFluidez(20), valorarTanda(20, 50, null), valorarTanda(20, 95, null),
      valorarTanda(20, 95, 10), valorarTanda(10, 95, 20), ...MODOS.flatMap((m) => [m.nombre, m.cuando]),
    );
    for (const t of textos) {
      expect(t).not.toMatch(DE_PROGRAMADOR);
      expect(t).not.toMatch(RETIRADOS);
    }
  });

  it('practicar unas teclas las nombra en el título, y la explicación no lo repite', () => {
    const e = generarRefuerzoDeTeclas([{ code: 'KeyE', fallos: 3 }, { code: 'KeyJ', fallos: 2 }],
      new Set(catalogo.lecciones.map((l) => l.id)))!;
    expect(e.titulo).toBe('Practicar la E y la J');
    expect(e.focus).not.toContain(nombreTecla('KeyE', ES_ISO));
  });
});
