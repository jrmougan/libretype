import { describe, expect, it } from 'vitest';
import { ES_ISO } from './keyboard/layouts';
import { MAYUSCULAS, nombreClave } from './fallos';
import { catalogo } from './lecciones/catalogo';
import { decidirResultado, fraseCobertura, type DatosResultado, type EnTemario } from './resultado';
import type { Resultado } from './intento.svelte';
import { OBJETIVO_PENDIENTE, OBJETIVO_PENDIENTE_ULTIMA } from './storage/objetivos';

const { lecciones, principal } = catalogo;
const NASALES = lecciones.find((l) => l.id === 'nasales')!;

const resultado = (o: Partial<Resultado> & { pct?: number; correct?: number } = {}): Resultado => {
  const { pct = 95, correct = 100, ...resto } = o;
  return {
    stats: { wpm: 18, accuracy: pct, correct, typed: 120, elapsedMs: 60000 },
    record: false, superadaAntes: false, mejora: false, costaron: [], dominadas: [], mejor: 'la S', espacios: 2, ...resto,
  };
};
const costaron = (...codes: string[]) => codes.map((code) => ({ code, nombre: nombreClave(code), fallos: 3 }));

const enTemario = (leccion = NASALES, seguidos = 1): EnTemario => ({
  leccion,
  siguiente: catalogo.siguiente(leccion.id) ?? null,
  esUltima: !catalogo.siguiente(leccion.id),
  finAlfabeto: principal.finAlfabeto === leccion.id,
  idioma: principal.idioma,
  seguidosSinLlegar: seguidos,
});
const decidir = (o: Partial<DatosResultado> = {}) => decidirResultado({
  modo: 'leccion', resultado: resultado(), texto: 'una nana', tono: 'sobrio', layout: ES_ISO,
  temario: enTemario(), ...o,
});
const textoDe = (v: ReturnType<typeof decidir>): string =>
  [v.titulo, ...v.detalle, v.objetivo, v.secundario?.texto, v.principal.texto, ...v.otros.map((b) => b.texto)].join(' ');
const destinos = (v: ReturnType<typeof decidir>) => [v.principal, ...v.otros].map((b) => b.destino);

describe('qué se dice al terminar una lección del temario', () => {
  it('superada por primera vez: lo aprendido, con sus teclas, y a dónde se va', () => {
    const v = decidir();
    expect(v).toMatchObject({ caso: 'superada', titulo: 'Lección superada', record: false, objetivo: null });
    expect(v.teclas.map((t) => t.etiqueta)).toEqual(['N', 'R']);
    expect(v.principal.texto).toBe('Siguiente: Las cinco vocales');
    expect(v.detalle).toEqual(['Ya puedes escribir unas 3 de cada 10 palabras del español.']);
    expect(decidir({ tono: 'juego' }).titulo).toBe('¡Lección superada!');
  });

  it('marca mejorada: chip de récord, y sin volver a celebrar la lección', () => {
    const v = decidir({ resultado: resultado({ record: true, superadaAntes: true }) });
    expect(v).toMatchObject({ caso: 'marca', record: true, titulo: 'Tu mejor marca en esta lección', teclas: [] });
  });

  it('ya superada y repetida bien', () => {
    const v = decidir({ resultado: resultado({ superadaAntes: true }) });
    expect(v).toMatchObject({ caso: 'repetida', record: false, teclas: [] });
    expect(destinos(v)).toEqual(['siguiente', 'repetir', 'inicio']);
  });

  it('ya superada y hoy por debajo: ni elogio, ni reproche, ni «lección superada»', () => {
    for (const tono of ['sobrio', 'juego'] as const) {
      const v = decidir({ tono, resultado: resultado({ pct: 0, correct: 0, superadaAntes: true }) });
      expect(v.caso).toBe('ya-superada');
      expect(`${v.titulo}. ${v.detalle.join(' ')}`)
        .toBe('Esta lección ya la tienes superada. Puedes repetirla o seguir.');
      expect(textoDe(v)).not.toMatch(/Lección superada|Objetivo|más de práctica/);
      expect(destinos(v)).toEqual(['repetir', 'siguiente', 'inicio']);
    }
  });

  it('aún sin superar: primero algo cierto, y luego la frase del objetivo', () => {
    const v = decidir({ resultado: resultado({ pct: 80 }) });
    expect(v).toMatchObject({
      caso: 'pendiente', titulo: 'Has escrito 98 letras a la primera',
      detalle: ['La que mejor te sale: la S.'], objetivo: OBJETIVO_PENDIENTE,
    });
    expect(v.principal.destino).toBe('repetir');
    // Con cifras y signos no son letras; con casi nada acertado, no se cuenta.
    expect(decidir({ texto: 'el 3 de mayo', resultado: resultado({ pct: 80 }) }).titulo).toContain('98 caracteres');
    expect(decidir({ resultado: resultado({ pct: 3, correct: 4, mejor: null }) }))
      .toMatchObject({ titulo: 'Has llegado hasta el final', detalle: [] });
    const ultima = lecciones.at(-1)!;
    expect(decidir({ temario: enTemario(ultima), resultado: resultado({ pct: 80 }) }).objetivo).toBe(OBJETIVO_PENDIENTE_ULTIMA);
  });

  it('alfabeto terminado: cierre propio, y también se puede seguir', () => {
    const raras = lecciones.find((l) => l.id === principal.finAlfabeto)!;
    const v = decidir({ temario: enTemario(raras) });
    expect(v).toMatchObject({ caso: 'alfabeto', cierre: true, secundario: null });
    expect(v.detalle[0]).toContain('cualquier palabra del español');
    expect(destinos(v)).toEqual(['siguiente', 'fluidez', 'propio', 'inicio']);
  });

  it('temario terminado: cierre propio con fluidez, texto propio e Inicio', () => {
    const v = decidir({ temario: enTemario(lecciones.at(-1)!) });
    expect(v).toMatchObject({ caso: 'temario', cierre: true, titulo: 'Has completado el temario' });
    expect(destinos(v)).toEqual(['fluidez', 'repetir', 'propio', 'inicio']);
    // Repetirla después ya no es terminarlo.
    const otra = decidir({ temario: enTemario(lecciones.at(-1)!), resultado: resultado({ superadaAntes: true }) });
    expect(otra).toMatchObject({ caso: 'repetida', cierre: false });
    expect(destinos(otra)).toEqual(['fluidez', 'repetir', 'inicio']);
  });

  it('a la segunda sin llegar, el refuerzo corto pasa a ser lo principal', () => {
    const flojo = { resultado: resultado({ pct: 70, costaron: costaron('KeyE', 'KeyJ') }), refuerzo: ['KeyE', 'KeyJ'] };
    const primera = decidir({ ...flojo, temario: enTemario(NASALES, 1) });
    expect([primera.principal.texto, primera.otros[0].texto]).toEqual(['Repetir', 'Practicar la E y la J']);
    const segunda = decidir({ ...flojo, temario: enTemario(NASALES, 2) });
    expect([segunda.principal.texto, segunda.otros[0].texto]).toEqual(['Practicar la E y la J', 'Repetir']);
    // Si no se puede preparar ninguno, queda repetir.
    expect(decidir({ ...flojo, refuerzo: [], temario: enTemario(NASALES, 3) }).principal.destino).toBe('repetir');
  });
});

describe('lo que costó, con su nombre', () => {
  const leccion = (id: string) => lecciones.find((l) => l.id === id)!;

  it('las mayúsculas y los signos no son teclas, y el botón dice lo mismo que la frase', () => {
    const con = (...c: string[]) => decidir({
      resultado: resultado({ pct: 80, costaron: costaron(...c) }), refuerzo: c, temario: enTemario(leccion('refranes')),
    });
    const mayusculas = con(MAYUSCULAS);
    expect(mayusculas.secundario?.texto).toBe('Lo que más costó esta vez: las mayúsculas. Es normal; se asienta practicando.');
    expect(mayusculas.otros.map((b) => b.texto)).toContain('Practicar las mayúsculas');
    expect(con('"', 'KeyA').secundario?.texto).toMatch(/^Lo que más costó esta vez: las comillas y la A\./);
    expect(con('KeyE', 'KeyA').secundario?.texto).toMatch(/^Las teclas que más costaron esta vez: la E y la A\./);
  });

  it('si es lo que estrena la lección, va antes que el logro, y también en los cierres', () => {
    const dominadas = ['KeyA', 'KeyS', 'KeyD'];
    for (const [id, nueva] of [['puntuacion', '¿'], ['raras', 'KeyW'], ['simbolos', '@']] as const) {
      const v = decidir({
        temario: enTemario(leccion(id)), resultado: resultado({ dominadas, costaron: costaron(nueva) }), refuerzo: [nueva],
      });
      expect(v.secundario?.texto, id).toContain(nombreClave(nueva));
      expect(destinos(v), id).toContain('refuerzo');
      // Lo que ya se conocía no le quita el sitio al logro.
      const vieja = decidir({
        temario: enTemario(leccion(id)), resultado: resultado({ dominadas, costaron: costaron('KeyE') }), refuerzo: ['KeyE'],
      });
      expect(vieja.secundario?.tipo, id).toBe(id === 'puntuacion' ? 'logro' : undefined);
    }
  });

  it('sin superar, dice que ha mejorado solo si es verdad', () => {
    const frase = 'Has acertado más que las otras veces.';
    expect(decidir({ resultado: resultado({ pct: 80, mejora: true }) }).detalle).toContain(frase);
    expect(decidir({ resultado: resultado({ pct: 80 }) }).detalle).not.toContain(frase);
    expect(decidir({ resultado: resultado({ pct: 95, mejora: true }) }).detalle).not.toContain(frase);
    expect(decidir({ resultado: resultado({ pct: 80, mejor: 'las mayúsculas' }) }).detalle)
      .toEqual(['Lo que mejor te sale: las mayúsculas.']);
  });
});

describe('fuera del temario', () => {
  const fuera = (modo: DatosResultado['modo'], o: Partial<DatosResultado> = {}) => decidir({ modo, temario: undefined, ...o });

  it.each([
    ['continua', 'Repaso terminado', 'Nuevo texto'],
    ['fluidez', 'Práctica terminada', 'Otra práctica'],
    ['refuerzo', 'Teclas repasadas', 'Volver a la lección'],
    ['propio', 'Texto terminado', 'Cambiar texto'],
    ['propia', 'Lección terminada.', 'Tus lecciones'],
  ] as const)('%s: su mensaje, sin objetivos ni desbloqueos', (modo, titulo, principal) => {
    for (const pct of [100, 40]) {
      const v = fuera(modo, { resultado: resultado({ pct }), valoracion: 'Primera tanda limpia.' });
      expect(v).toMatchObject({ caso: modo, titulo, objetivo: null, teclas: [] });
      expect(textoDe(v)).not.toMatch(/superada|Objetivo|desbloque|Siguiente/);
      expect([v.principal, ...v.otros].map((b) => b.texto)).toContain(principal);
    }
    expect(fuera(modo).principal.texto).toBe(principal);
  });

  it('el repaso habla de frases solo si el texto las llevaba', () => {
    expect(fuera('continua', { texto: 'sala falda' }).detalle[0]).not.toMatch(/frase/);
    expect(fuera('continua', { texto: 'sala Hola, ¿qué tal? falda' }).detalle[0]).toMatch(/otras frases/);
  });

  it('el botón de vuelta del refuerzo dice a dónde lleva', () => {
    const vuelta = (volverA?: DatosResultado['volverA']) => fuera('refuerzo', { volverA }).principal;
    expect(vuelta('fluidez')).toEqual({ destino: 'volver', texto: 'Volver a «Coger soltura»' });
    expect(vuelta('continua').texto).toBe('Volver a «Repasar lo aprendido»');
    expect(vuelta('propio').texto).toBe('Volver a «Tu propio texto»');
    expect(vuelta('toca').texto).toBe('Seguir con la lección');
    expect(vuelta('leccion').texto).toBe('Volver a la lección');
    expect(textoDe(fuera('refuerzo', { volverA: 'fluidez' }))).not.toContain('lección');
  });

  it('acabado el refuerzo, volver a la lección es lo principal también si costó', () => {
    const v = fuera('refuerzo', { resultado: resultado({ pct: 40, costaron: costaron('KeyE') }), refuerzo: ['KeyE'] });
    expect(destinos(v)).toEqual(['volver', 'repetir', 'inicio']);
  });
});

describe('el mensaje secundario', () => {
  it('el logro dice lo que se mide y explica lo que se verá', () => {
    const logro = (dominadas: string[], o: Partial<DatosResultado> = {}) =>
      decidir({ resultado: resultado({ dominadas }), ...o }).secundario?.texto;
    expect(logro(['KeyA', 'KeyF'])).toBe('La A y la F ya te salen con soltura: en el teclado verás un punto en su lugar.');
    expect(logro(['KeyA'])).toBe('La A ya te sale con soltura: en el teclado verás un punto en su lugar.');
    expect(logro(['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ'])).toMatch(/^5 teclas ya te salen/);
    // Con las letras siempre visibles no hay punto que anunciar.
    expect(logro(['KeyA'], { conPuntos: false })).toBe('La A ya te sale con soltura.');
    // El espacio conserva su rótulo: tampoco cambia nada.
    expect(logro(['Space'])).toBeUndefined();
  });

  it('una sola tecla que costó se dice en singular', () => {
    expect(decidir({ resultado: resultado({ costaron: costaron('KeyP') }) }).secundario?.texto)
      .toBe('La tecla que más costó esta vez: la P. Es normal; se asienta practicando.');
  });

  // Por modos: todos en un solo test se acercaban a su límite de tiempo.
  it.each(['leccion', 'propia', 'refuerzo', 'continua', 'fluidez', 'propio'] as const)(
    'en todas las combinaciones de %s: uno como mucho, ninguna tecla en los dos lados y nada de «sin mirar»', (modo) => {
    const teclas = [[], ['KeyA'], ['KeyA', 'KeyS'], ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG']];
    const deCostaron = [[], ['KeyE'], ['KeyE', 'KeyJ'], ['KeyN', '@'], [MAYUSCULAS]];
    let vistos = 0;
      for (const tono of ['sobrio', 'juego'] as const)
        for (const pct of [0, 50, 89, 90, 100])
          for (const superadaAntes of [false, true])
            for (const record of [false, true])
              for (const dominadas of teclas)
                for (const c of deCostaron)
                  for (const repaso of [false, true])
                    for (const l of [NASALES, lecciones[8], lecciones.at(-1)!]) {
                      const v = decidir({
                        modo, tono, repaso, refuerzo: c, valoracion: 'x',
                        temario: modo === 'leccion' ? enTemario(l, 2) : undefined,
                        resultado: resultado({ pct, superadaAntes, record, dominadas, costaron: costaron(...c) }),
                      });
                      vistos++;
                      const t = textoDe(v);
                      const mensajes = [/con soltura/, /costaron|costó|resistido/, /repasar!|llevan tiempo/].filter((re) => re.test(t));
                      expect(mensajes.length).toBeLessThanOrEqual(1);
                      expect(t).not.toMatch(/sin mirar|undefined|null/i);
                      // Siempre se sabe cómo seguir, y siempre hay salida.
                      expect(v.principal.texto).toBeTruthy();
                      expect(destinos(v)).toContain('inicio');
                      expect(new Set(destinos(v)).size).toBe(destinos(v).length);
                      expect(v.otros.length).toBeLessThanOrEqual(4);
                      if (v.secundario?.tipo === 'logro') expect(t).not.toMatch(/Practicar/);
                      if (tono === 'sobrio') expect(t).not.toMatch(/[¡!]/);
                      if (modo === 'leccion' && pct < 90) expect(t).not.toMatch(/Lección superada/);
                    }
    expect(vistos).toBeGreaterThan(900);
  });
});

describe('la cobertura, como se dice en voz alta', () => {
  it('cuadra con el dato y no dice nunca cero ni diez de cada diez', () => {
    const f = (pct: number) => fraseCobertura(pct, 'español');
    expect(f(39.1)).toBe('Ya puedes escribir unas 4 de cada 10 palabras del español.');
    expect(f(5.5)).toBe('Ya puedes escribir más o menos una de cada 20 palabras del español.');
    expect(f(12)).toContain('una de cada 10 palabras');
    expect(f(98.1)).toBe('Ya puedes escribir casi todas las palabras del español.');
    expect(f(100)).toBeNull();
  });
});
