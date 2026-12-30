import { describe, expect, it } from 'vitest';
import { anotarFallo, enumerar, mejorTecla, nombreTecla, teclasConMasFallos } from './fallos';

describe('las teclas que más costaron en el intento', () => {
  it('solo apunta los fallos y no muta el mapa anterior', () => {
    const vacio = new Map<string, number>();
    const a = anotarFallo(vacio, 'KeyA', true);
    expect(a.size).toBe(0);
    const b = anotarFallo(anotarFallo(a, 'KeyP', false), 'KeyP', false);
    expect(b.get('KeyP')).toBe(2);
    expect(vacio.size).toBe(0);
  });

  it('devuelve como mucho tres, de más a menos fallos', () => {
    const m = new Map([['KeyA', 1], ['KeyP', 4], ['Quote', 2], ['Space', 3], ['KeyS', 0]]);
    const top = teclasConMasFallos(m);
    expect(top.map((t) => t.code)).toEqual(['KeyP', 'Space', 'Quote']);
    expect(top.map((t) => t.nombre)).toEqual(['la P', 'el espacio', 'la tilde (´)']);
  });

  it('un intento sin fallos no tiene nada que contar', () => {
    expect(teclasConMasFallos(new Map())).toEqual([]);
    expect(teclasConMasFallos(new Map([['KeyA', 0]]))).toEqual([]);
  });

  it('un fallo suelto no se nombra: es un despiste', () => {
    expect(teclasConMasFallos(new Map([['KeyA', 1], ['KeyP', 2]])).map((t) => t.code)).toEqual(['KeyP']);
  });

  it('las que se piden aparte dejan su sitio a la siguiente', () => {
    const m = new Map([['KeyA', 5], ['KeyP', 4], ['KeyS', 3]]);
    expect(teclasConMasFallos(m, 2, undefined, ['KeyA']).map((t) => t.code)).toEqual(['KeyP', 'KeyS']);
  });

  it('la que mejor sale es la que menos falla y más se ha tocado, sin contar el espacio', () => {
    const aciertos = new Map([['Space', 30], ['KeyA', 20], ['KeyS', 12], ['KeyD', 9], ['KeyF', 2]]);
    expect(mejorTecla(aciertos, new Map([['KeyA', 1]]))).toBe('la S');
    expect(mejorTecla(aciertos, new Map([['KeyA', 1], ['KeyS', 1], ['KeyD', 1]]))).toBe('la A');
    expect(mejorTecla(new Map([['KeyF', 2], ['Space', 9]]), new Map())).toBeNull();
    expect(mejorTecla(new Map([['KeyA', 20]]), new Map([['KeyA', 2]]))).toBeNull();
  });

  it('nombra las teclas como se dicen', () => {
    expect(nombreTecla('KeyA')).toBe('la A');
    expect(nombreTecla('Semicolon')).toBe('la Ñ');
    expect(nombreTecla('Digit5')).toBe('el 5');
    expect(nombreTecla('Comma')).toBe('la coma');
  });

  it('enumera en castellano', () => {
    expect(enumerar(['la P'])).toBe('la P');
    expect(enumerar(['la P', 'la A'])).toBe('la P y la A');
    expect(enumerar(['la P', 'la A', 'el espacio'])).toBe('la P, la A y el espacio');
  });
});
