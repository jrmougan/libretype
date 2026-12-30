import { describe, expect, it } from 'vitest';
import { ES_ISO, LAYOUTS } from '../keyboard/layouts';
import { catalogo } from './catalogo';
import { generarCalentamiento, pulsacionesDe } from './calentamiento';
import { caracteresEscribibles } from './texto';

const SEMILLAS = Array.from({ length: 200 }, (_, i) => i * 7919 + 13);
const de = (id: string, semilla = 1): string => generarCalentamiento(id, semilla, ES_ISO);
/** Tienen demasiadas teclas para que en 30 pulsaciones salgan todas dos veces. */
const REPARTIDAS = new Set(['mayusculas', 'numeros']);

describe('calentamiento', () => {
  it('es corto y solo usa teclas ya enseñadas o de la lección', () => {
    for (const layout of LAYOUTS) {
      const escribibles = caracteresEscribibles(layout);
      for (const l of catalogo.lecciones) {
        const permitidas = catalogo.alfabetoHasta(l.id);
        for (const s of SEMILLAS) {
          const texto = generarCalentamiento(l.id, s, layout);
          const donde = `${l.id} (${s}): ${texto}`;
          expect([...texto].filter((ch) => ch !== ' ' && !(permitidas.has(ch) && escribibles.has(ch))), donde).toEqual([]);
          expect(texto, donde).toBe(texto.trim().replace(/ +/g, ' '));
          const n = pulsacionesDe(texto, layout);
          expect(n, donde).toBeGreaterThanOrEqual(17);
          expect(n, donde).toBeLessThanOrEqual(31);
        }
      }
    }
  });

  it('cada tecla nueva sale al menos dos veces', () => {
    for (const l of catalogo.lecciones.filter((x) => !REPARTIDAS.has(x.id))) {
      for (const s of SEMILLAS) {
        const texto = de(l.id, s);
        for (const ch of l.nuevas) {
          expect(texto.split(ch).length - 1, `${l.id} (${s}): «${ch}» en ${texto}`).toBeGreaterThanOrEqual(2);
        }
      }
    }
  });

  it('las cifras salen todas y las mayúsculas se reparten, con las dos manos en cada intento', () => {
    for (const s of SEMILLAS) for (const n of '1234567890') expect(de('numeros', s)).toContain(n);
    const vistas = new Set(SEMILLAS.flatMap((s) => [...de('mayusculas', s)]));
    for (const ch of 'ABCDEFGHIJKLMNÑOPQRSTUVWXYZ') expect(vistas.has(ch), ch).toBe(true);
    for (const s of SEMILLAS) {
      expect(de('mayusculas', s)).toMatch(/[QWERTASDFGZXCVB]/);
      expect(de('mayusculas', s)).toMatch(/[YUIOPHJKLÑNM]/);
    }
  });

  it('nunca lleva un acento suelto: cambia según la plataforma', () => {
    for (const l of catalogo.lecciones) {
      for (const s of SEMILLAS) expect(de(l.id, s), l.id).not.toMatch(/[´¨`^]/);
    }
    expect(de('tildes')).toMatch(/^[áéíóú ]+$/);
  });

  it('es determinista con su semilla', () => {
    for (const l of catalogo.lecciones) expect(de(l.id, 42)).toBe(de(l.id, 42));
  });

  it('la primera lección conoce las ocho por parejas, desde la F y la J', () => {
    expect(de('reposo')).toBe('fjf jfj dkd kdk sls lsl aña ñañ');
  });

  it('cada tecla se alterna con la de reposo de su dedo', () => {
    for (const s of SEMILLAS) {
      expect(de('vocales-1', s).split(' ')).toEqual(expect.arrayContaining(['ded', 'lol', 'eoe', 'oeo']));
      expect(de('consonantes', s).split(' ')).toEqual(expect.arrayContaining(['fbf', 'fgf', 'fvf']));
    }
  });

  it('los signos por parejas se abren y se cierran en su orden', () => {
    for (const s of SEMILLAS) {
      expect(de('puntuacion', s)).toContain('¿ñ?');
      for (const p of de('puntuacion', s).split(' ')) expect(p).toMatch(/^(¿ñ\?|¡ñ!|\.l\.|,k,)$/);
      expect(de('refranes', s)).toContain('(k)');
    }
  });

  it('una lección que no es del catálogo no tiene', () => {
    expect(de('propia:x')).toBe('');
  });
});
