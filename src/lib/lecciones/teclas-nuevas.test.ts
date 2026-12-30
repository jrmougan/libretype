import { describe, expect, it } from 'vitest';
import { ES_ISO } from '../keyboard/layouts';
import { catalogo } from './catalogo';
import { teclasNuevas } from './teclas-nuevas';

const de = (id: string): string[] => teclasNuevas(catalogo.leccion(id)!, ES_ISO).map((t) => t.etiqueta);

describe('las teclas que estrena una lección', () => {
  it('son teclas y no caracteres: la tilde es una, y las mayúsculas también', () => {
    expect(de('reposo')).toEqual(['A', 'S', 'D', 'F', 'J', 'K', 'L', 'Ñ']);
    expect(de('tildes')).toEqual(['´']);
    expect(de('raras')).toEqual(['Z', 'X', 'W', '¨']);
    expect(de('mayusculas')).toEqual(['Mayús']);
  });

  it('ninguna lección del catálogo se queda sin tecla que enseñar', () => {
    for (const l of catalogo.lecciones) expect(de(l.id).length, l.id).toBeGreaterThan(0);
  });

  it('los signos llevan nombre: suelto, un lector de pantalla no lo dice', () => {
    for (const l of catalogo.lecciones) {
      for (const t of teclasNuevas(l, ES_ISO)) expect(t.nombre, t.etiqueta).toMatch(/[\p{L}\p{N}]/u);
    }
  });
});
