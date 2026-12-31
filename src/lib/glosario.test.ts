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
import { VOCES } from './voz';

const fuentes = {
  ...import.meta.glob<string>('../**/*.{ts,svelte}', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../*.{ts,svelte}', { query: '?raw', import: 'default', eager: true }),
};
/** El código sin comentarios: ahí sí se puede hablar de tandas y de tramos. */
const sinComentarios = (s: string): string =>
  s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
/** Quita lo que va entre llaves, de dentro afuera. */
const sinLlaves = (s: string, llaves: RegExp): string => {
  for (let antes = ''; antes !== s;) { antes = s; s = s.replace(llaves, ' '); }
  return s;
};
/** Lo que se lee del marcado de un componente: ni guion, ni estilos, ni expresiones, ni etiquetas. */
const visible = (s: string): string =>
  sinLlaves(sinComentarios(s).replace(/<(script|style)[\s\S]*?<\/\1>/g, ''), /\{[^{}]*\}/g)
    .replace(/<\/?[a-z][^>]*>/gi, ' ').replace(/\s+/g, ' ');
/** Las cadenas del código, también las que van dentro de una expresión del marcado. */
const cadenas = (s: string): string[] => {
  const limpio = sinComentarios(s).replace(/<style[\s\S]*?<\/style>/g, '');
  return [
    // Las rutas de los módulos no las lee nadie.
    ...(limpio.match(/'[^'\n]*'|"[^"\n]*"/g) ?? []).filter((c) => !/^.\.{1,2}\//.test(c)),
    ...(sinLlaves(limpio, /\$\{[^{}]*\}/g).match(/`[^`]*`/g) ?? []),
  ];
};

const RETIRADOS = /vocabulario acumulado|tanda limpia|refuerzo de teclas|práctica intensiva|prueba de colocación|ritmo de referencia/i;
/** Más estricto, para lo que se lee: en los identificadores siguen los nombres de siempre. */
const DE_PROGRAMADOR = /\b(tandas?|tramos?|sesión|sesiones|intentos?|ejercicios?|desbloque\p{L}*|bloquead[oa]s?|acumulad[oa]s?|domina\p{L}*)\b/iu;

const malosEn = (donde: string, textos: readonly string[]): string[] =>
  textos.flatMap((t) => { const m = DE_PROGRAMADOR.exec(t); return m ? [`${donde}: ${m[0]} en ${t.slice(Math.max(0, m.index - 40), m.index + 40)}`] : []; });

describe('glosario', () => {
  const deLaApp = Object.entries(fuentes).filter(([f]) => !/\.test\.ts$|\/pruebas\//.test(f));

  it('ningún texto de la interfaz usa los términos retirados', () => {
    // Si el patrón de ficheros dejara de encajar, esto pasaría en verde sin mirar nada.
    expect(deLaApp.map(([f]) => f)).toEqual(expect.arrayContaining(['../App.svelte', './refuerzo.ts']));
    const malos = deLaApp.filter(([, s]) => RETIRADOS.test(sinComentarios(s).replace(/\s+/g, ' '))).map(([f]) => f);
    expect(malos).toEqual([]);
  });

  it('ningún componente habla como un programador, ni en el marcado ni en sus cadenas', () => {
    const componentes = deLaApp.filter(([f]) => f.startsWith('./components/') || f === '../App.svelte');
    expect(componentes.map(([f]) => f)).toEqual(expect.arrayContaining(
      ['Progreso', 'TarjetaPausa', 'PanelAjustes', 'DatosYPersonas', 'Perfiles', 'Informe', 'InformeAlumno', 'ResultadoLeccion']
        .map((n) => `./components/${n}.svelte`)));
    expect(componentes.flatMap(([f, s]) => malosEn(f, [visible(s), ...cadenas(s)]))).toEqual([]);
  });

  it.each(['voz.ts', 'resultado.ts', 'storage/objetivos.ts', 'storage/comparacion.ts', 'storage/informe.ts'])(
    '%s tampoco', (nombre) => {
      const textos = cadenas(fuentes[`./${nombre}`]);
      expect(textos.length).toBeGreaterThan(0);
      expect(malosEn(nombre, textos)).toEqual([]);
    },
  );

  it('ni lo que se dice de una copia que no vale', () => {
    // Solo los avisos: en el resto del almacén «sesiones» es el nombre de la tabla.
    const avisos = [...sinComentarios(fuentes['./storage/almacen.ts']).matchAll(/new Error\(([^)]*)\)/g)].map((m) => m[1]);
    expect(avisos.length).toBeGreaterThan(3);
    expect(malosEn('almacen.ts', avisos)).toEqual([]);
  });

  it('en ninguna de las dos voces se termina un «refuerzo»', () => {
    for (const voz of Object.values(VOCES)) for (const t of Object.values(voz)) expect(t).not.toMatch(/refuerzo/i);
  });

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
