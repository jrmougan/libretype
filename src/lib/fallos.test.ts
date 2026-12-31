import { describe, expect, it } from 'vitest';
import { anotarFallo, claveDe, clavesDe, enumerar, MAYUSCULAS, nombreClave, mejorTecla, nombreTecla, teclasConMasFallos } from './fallos';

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

  it('las letras se cuentan por tecla; las mayúsculas, juntas; signos y cifras, por sí mismos', () => {
    expect(claveDe('a', 'KeyA')).toBe('KeyA');
    expect(claveDe('ñ', 'Semicolon')).toBe('Semicolon');
    expect(claveDe('á', 'Quote')).toBe('Quote');
    expect(claveDe(' ', 'Space')).toBe('Space');
    for (const ch of 'LÑÁ') expect(claveDe(ch, 'KeyL')).toBe(MAYUSCULAS);
    for (const ch of '2"@') expect(claveDe(ch, 'Digit2')).toBe(ch);
    // De lo que estrena «Tildes», la tilde: las vocales ya se conocían.
    expect([...clavesDe('áéíóú')]).toEqual(['Quote']);
  });

  it('cada cosa con su nombre y su artículo', () => {
    expect(['"', '/', '@', '€', '%', ':', ';', '-', '.', ',', '¿', '?', '¡', '!', '(', ')', '7', MAYUSCULAS, 'KeyL', 'Quote']
      .map((c) => nombreClave(c))).toEqual([
      'las comillas', 'la barra', 'la arroba', 'el euro', 'el tanto por ciento', 'los dos puntos',
      'el punto y coma', 'el guion', 'el punto', 'la coma', 'abrir interrogación', 'cerrar interrogación',
      'abrir exclamación', 'cerrar exclamación', 'abrir paréntesis', 'cerrar paréntesis', 'el 7',
      'las mayúsculas', 'la L', 'la tilde (´)',
    ]);
  });

  it('la diéresis tiene nombre propio: no es «la tilde y la U»', () => {
    expect([claveDe('ü', 'Quote'), claveDe('ü', 'KeyU')]).toEqual(['ü', 'ü']);
    expect(nombreClave('ü')).toBe('la diéresis (¨)');
    expect([...clavesDe('ü')]).toEqual(['ü']);
  });

  it('lo que estrena la lección va delante aunque otra cosa haya fallado más', () => {
    const m = new Map([['KeyA', 9], ['KeyS', 5], ['¿', 2]]);
    expect(teclasConMasFallos(m, 2, undefined, [], new Set(['¿'])).map((t) => t.code)).toEqual(['¿', 'KeyA']);
  });

  it('enumera en castellano', () => {
    expect(enumerar(['la P'])).toBe('la P');
    expect(enumerar(['la P', 'la A'])).toBe('la P y la A');
    expect(enumerar(['la P', 'la A', 'el espacio'])).toBe('la P, la A y el espacio');
  });
});
