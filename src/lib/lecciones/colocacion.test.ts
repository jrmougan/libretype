import { describe, expect, it } from 'vitest';
import { leccionesSuperadas, PCT_OBJETIVO } from '../storage/objetivos';
import type { Sesion } from '../storage/progreso';
import { catalogo, crearCatalogo } from './catalogo';
import {
  PALABRAS_POR_TRAMO, partesDe, prepararColocacion, repartirSesion, tramoDe, trasParte, type Colocacion,
} from './colocacion';
import { ejercicioDe } from './ejercicio';
import { comprobarCurso } from './garantias';
import { IDS_RESERVADOS } from './ids';
import type { Curso } from './tipos';

const hecha = (pctAcierto: number, extra: Partial<Sesion> = {}): Sesion => ({
  leccion: 'colocacion', ppm: 30, pctAcierto, aciertos: 67, escritos: 71, ms: 28403,
  terminadaEn: '2026-09-01T10:00:00Z', ...extra,
});
const curso = catalogo.principal;
const ids = curso.lecciones.map((l) => l.id);
const partes = partesDe(curso);
const suma = (ss: readonly Sesion[], campo: 'escritos' | 'aciertos' | 'ms'): number =>
  ss.reduce((n, s) => n + s[campo], 0);

describe('las partes del curso de español', () => {
  it('son cinco y entre todas cubren cada lección una sola vez', () => {
    expect(partes.map((p) => p.titulo)).toEqual([
      'Letras básicas', 'Tildes y consonantes', 'Alfabeto completo', 'Mayúsculas y puntuación', 'Números y símbolos',
    ]);
    expect(partes.map((p) => p.lecciones.at(-1))).toEqual(['vocales-2', 'consonantes', 'raras', 'puntuacion', 'simbolos']);
    expect(partes.flatMap((p) => p.lecciones)).toEqual(ids);
  });

  it('cada una pide solo lo enseñado y todo lo que estrena: tildes, signos y cifras', () => {
    for (const p of partes) {
      const permitidas = catalogo.alfabetoHasta(p.lecciones.at(-1)!);
      expect([...p.texto].filter((c) => c !== ' ' && !permitidas.has(c)), p.titulo).toEqual([]);
      expect(p.texto.split(' ').length, p.titulo).toBeGreaterThanOrEqual(12);
      expect(p.texto.split(' ').length, p.titulo).toBeLessThanOrEqual(18);
      const nuevas = p.lecciones.flatMap((id) => [...catalogo.leccion(id)!.nuevas]).filter((c) => !/\p{Lu}/u.test(c));
      expect(nuevas.filter((c) => !p.texto.includes(c)), p.titulo).toEqual([]);
    }
    for (const c of 'áéíóú') expect(partes[1].texto).toContain(c);
    for (const c of '.,¿?¡!') expect(partes[3].texto).toContain(c);
    for (const c of '1234567890:;"()-/@€%') expect(partes[4].texto).toContain(c);
    expect(new Set(partes[3].texto.match(/\p{Lu}/gu)).size).toBeGreaterThanOrEqual(12);
  });
});

describe('garantías de la prueba en cualquier curso', () => {
  const con = (i: number, cambios: object): string => comprobarCurso({
    ...curso, colocacion: curso.colocacion!.map((p, j) => (j === i ? { ...p, ...cambios } : p)),
  }).join('\n');

  it('el curso de español las cumple', () => {
    expect(comprobarCurso(curso)).toEqual([]);
  });

  it.each([
    ['una tecla sin enseñar', 0, { texto: `${partes[0].texto} qué` }, 'usa q é antes de enseñarlas'],
    ['una cifra que falta', 4, { texto: partes[4].texto.replace('8', '7') }, 'no pide 8'],
    ['una tilde que falta', 1, { texto: partes[1].texto.replace('café', 'cafe') }, 'no pide é'],
    ['pocas mayúsculas', 3, { texto: partes[3].texto.replace('Bruno', 'bruno').replace('Diego', 'diego') }, 'solo pide 11 mayúsculas'],
    ['una sola mano', 3, { texto: '¡Hola, Juan! ¿Kiko, Luis, Marta, Nuria, Olga, Pablo? Uma, Yago, Íñigo, Óscar, Úrsula.' }, 'no reparte las mayúsculas'],
    ['un texto largo', 0, { texto: `${partes[0].texto} de la ladera` + ' da' }, 'tiene 19 palabras'],
    ['una frase cortada', 3, { texto: partes[3].texto.slice(0, -1) }, 'no empieza y acaba en frase completa'],
    ['un signo sin cerrar', 3, { texto: partes[3].texto.replace('¿', '') }, 'deja un signo sin abrir o sin cerrar'],
    ['unas comillas sueltas', 4, { texto: partes[4].texto.replace('6/4"', '6/4') }, 'deja un signo sin abrir o sin cerrar'],
    ['una lección que no existe', 1, { hasta: 'nada' }, 'no existe o va antes'],
    ['lecciones fuera', 4, { hasta: 'numeros' }, 'no llega a «Un día cualquiera»'],
  ])('avisa de %s', (_que, i, cambios, problema) => {
    expect(con(i, cambios)).toContain(problema);
  });
});

describe('un curso sin partes propias', () => {
  const { colocacion: _, ...resto } = curso;
  const suelto: Curso = resto;

  it('conserva una parte por lección, con palabras de su texto que tocan lo nuevo', () => {
    const suyas = partesDe(suelto);
    expect(suyas.map((p) => p.lecciones)).toEqual(ids.map((id) => [id]));
    suyas.forEach((p, i) => {
      const l = curso.lecciones[i];
      expect(p).toMatchObject({ titulo: l.title, texto: tramoDe(l) });
      expect(` ${l.text} `).toContain(` ${p.texto} `);
      expect(p.texto.split(' ').length).toBeLessThanOrEqual(PALABRAS_POR_TRAMO);
      expect([...l.nuevas].some((c) => p.texto.includes(c)), l.id).toBe(true);
    });
  });

  it('elige las palabras que más teclas nuevas tocan, no siempre las primeras', () => {
    expect(tramoDe(catalogo.leccion('un-dia')!)).toMatch(/[:;]/);
    expect(tramoDe(catalogo.leccion('refranes')!)).toMatch(/["()]/);
    const reposo = catalogo.leccion('reposo')!;
    expect(tramoDe(reposo, 100)).toBe(reposo.text);
  });

  it('avanza de lección en lección', () => {
    const uno = crearCatalogo([suelto]);
    const c = prepararColocacion(new Set(), suelto.id, uno)!;
    const r = trasParte(c, hecha(95), new Set(), uno);
    expect(r.sesiones.map((s) => s.leccion)).toEqual([ids[0]]);
    expect(r.estado).toMatchObject({ fase: 'parte', actual: 1 });
  });
});

describe('repartir lo tecleado', () => {
  it('la suma es exactamente lo tecleado, sean cuantas sean las lecciones', () => {
    for (let n = 1; n <= 7; n++) {
      for (const [escritos, aciertos, ms] of [[71, 67, 28403], [90, 81, 60001], [13, 12, 7], [70, 70, 0]]) {
        const ss = repartirSesion(hecha(95, { escritos, aciertos, ms }), ids.slice(0, n));
        expect(ss.map((s) => s.leccion)).toEqual(ids.slice(0, n));
        expect([suma(ss, 'escritos'), suma(ss, 'aciertos'), suma(ss, 'ms')]).toEqual([escritos, aciertos, ms]);
        for (const s of ss) {
          expect(s.aciertos).toBeLessThanOrEqual(s.escritos);
          expect(s.aciertos).toBeGreaterThanOrEqual(0);
          // Lo medido es la parte entera: ni se inventa ni se trocea.
          expect([s.ppm, s.pctAcierto]).toEqual([30, 95]);
        }
      }
    }
  });
});

describe('el recorrido', () => {
  const empezar = (superadas: string[] = []): Colocacion => (
    { ...prepararColocacion(new Set(superadas), curso.id)!, fase: 'parte' }
  );

  it('empieza en la primera parte con algo sin superar, y con todo superado no se ofrece', () => {
    expect(prepararColocacion(new Set())).toMatchObject({ fase: 'antes', actual: 0, repetida: false, avanza: false });
    expect(prepararColocacion(new Set(ids.slice(0, 2)))?.actual).toBe(0);
    expect(prepararColocacion(new Set(ids.slice(0, 5)))?.actual).toBe(1);
    expect(prepararColocacion(new Set(ids.slice(0, 9)))?.actual).toBe(3);
    expect(prepararColocacion(new Set(ids))).toBeNull();
  });

  it('superar una parte guarda una sesión por lección pendiente, y ninguna por las ya superadas', () => {
    const { estado, sesiones } = trasParte(empezar(ids.slice(0, 2)), hecha(PCT_OBJETIVO), new Set(ids.slice(0, 2)));
    expect(sesiones.map((s) => s.leccion)).toEqual(['nasales', 'vocales-2']);
    expect(suma(sesiones, 'escritos')).toBe(71);
    expect(estado).toMatchObject({ fase: 'parte', actual: 1, avanza: true });
    // El desbloqueo de siempre lo reconoce sin cambiar nada.
    expect(catalogo.nivelDesbloqueado(new Set([...ids.slice(0, 2), ...leccionesSuperadas(sesiones)]))).toBe(4);
  });

  it('se salta las partes que ya estaban superadas', () => {
    const ya = new Set(partes[1].lecciones);
    expect(trasParte(empezar(), hecha(97), ya).estado.actual).toBe(2);
  });

  it('si cuesta, deja repetir una vez; a la segunda se para, y no guarda nada', () => {
    const floja = hecha(PCT_OBJETIVO - 1);
    const uno = trasParte(empezar(), floja, new Set());
    expect(uno.sesiones).toEqual([]);
    expect(uno.estado).toMatchObject({ fase: 'otra', actual: 0, avanza: false });
    const dos = trasParte({ ...uno.estado, fase: 'parte', repetida: true }, floja, new Set());
    expect(dos.sesiones).toEqual([]);
    expect(dos.estado).toMatchObject({ fase: 'fin', actual: 0, avanza: false });
  });

  it('repetirla bien sigue adelante, y la parte siguiente vuelve a tener su segunda vez', () => {
    const r = trasParte({ ...empezar(), repetida: true }, hecha(95), new Set());
    expect(r.estado).toMatchObject({ fase: 'parte', actual: 1, repetida: false });
  });

  it('las cinco bien hechas dan por superado todo el curso, sin multiplicar los totales', () => {
    let c = empezar();
    const todas: Sesion[] = [];
    for (let i = 0; i < partes.length; i++) {
      expect(c).toMatchObject({ fase: 'parte', actual: i });
      const r = trasParte(c, hecha(96), leccionesSuperadas(todas));
      todas.push(...r.sesiones);
      c = r.estado;
    }
    expect(c).toMatchObject({ fase: 'fin', avanza: true });
    expect(todas.map((s) => s.leccion)).toEqual(ids);
    expect(leccionesSuperadas(todas).size).toBe(ids.length);
    expect(suma(todas, 'escritos')).toBe(71 * 5);
    expect(suma(todas, 'ms')).toBe(28403 * 5);
  });
});

describe('una parte es un ejercicio más', () => {
  const e = (repetida: boolean) =>
    ejercicioDe({ tipo: 'colocacion', parte: partes[1], numero: 2, total: 5, repetida }, []);

  it('dice por dónde va, sin cifras de rendimiento ni umbral', () => {
    expect(e(false)).toMatchObject({ titulo: 'Busca tu punto de partida · Parte\u00a02\u00a0de\u00a05', texto: partes[1].texto });
    expect(e(false).explicacion).toContain('Tildes y consonantes');
    expect(e(false).explicacion).not.toMatch(/\d|%|[Oo]bjetivo/);
  });

  it('repetirla monta la práctica de cero, y su identificador no puede ser una lección', () => {
    expect(e(true).clave).not.toBe(e(false).clave);
    expect(IDS_RESERVADOS.has(e(false).idSesion)).toBe(true);
  });
});
