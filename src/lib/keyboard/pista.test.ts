import { describe, it, expect } from 'vitest';
import { anuncioDe, mayusPara, pistaDe, type DatosPista } from './pista';
import { buildIndex, ES_ISO, FINGER_NAMES } from './layouts';

const indice = buildIndex(ES_ISO);
const datos = (ch: string, n = 0, resto: Partial<DatosPista> = {}): DatosPista => {
  const pasos = indice.get(ch)!;
  return { paso: pasos[n], despues: pasos[n].dead ? pasos[1] ?? null : null, caracter: ch, ...resto };
};
const titulo = (ch: string, n = 0, resto: Partial<DatosPista> = {}): string => pistaDe(datos(ch, n, resto)).titulo;

describe('la frase de la pista', () => {
  it('nombra los dos dedos cuando hay que mantener otra tecla', () => {
    expect(titulo('E')).toBe('Mayús con el meñique derecho y E con el corazón izquierdo');
    expect(titulo('L')).toBe('Mayús con el meñique izquierdo y L con el anular derecho');
    expect(titulo('@')).toMatch(/^(AltGr|Opción) con el pulgar derecho y «@» con el anular izquierdo$/);
  });

  it('la Mayús es la de la mano contraria', () => {
    expect(mayusPara('l-middle')).toBe('ShiftRight');
    expect(mayusPara('r-ring')).toBe('ShiftLeft');
  });

  it('la diéresis se llama diéresis, y explica la Mayús y la espera', () => {
    const p = pistaDe(datos('ü'));
    expect(p.titulo).toBe('Diéresis: Mayús con el meñique izquierdo y «¨» con el meñique derecho');
    expect(p.descripcion).toBe('Es una diéresis: no se verá nada hasta que pulses la u.');
    expect(titulo('á')).toBe('Acento con el meñique derecho');
  });

  it('tras fallar dice dónde se sigue; a la tercera, que espera', () => {
    expect(titulo('a', 0, { seguidos: 1 })).toBe('Aquí va la A, con el meñique izquierdo');
    expect(titulo('a', 0, { seguidos: 2 })).toBe('Aquí va la A, con el meñique izquierdo');
    expect(titulo('a', 0, { seguidos: 3 })).toBe('Te espero aquí: la A, con el meñique izquierdo');
    expect(titulo(' ', 0, { seguidos: 1 })).toBe('Aquí va el espacio, con el pulgar');
    expect(titulo('E', 0, { seguidos: 1 }))
      .toBe('Aquí va la E mayúscula: Mayús con el meñique derecho y E con el corazón izquierdo');
    expect(titulo('á', 0, { seguidos: 1 })).toBe('Aquí va la Á: primero el acento, con el meñique derecho');
    expect(titulo('á', 1, { seguidos: 1 })).toBe('Ahora la A, con el meñique izquierdo');
  });

  it('con la letra grande dice lo mismo en una línea', () => {
    const corto = (ch: string, seguidos = 0, n = 0) => titulo(ch, n, { corta: true, seguidos });
    expect(corto('E')).toBe('Meñique derecho y corazón izquierdo');
    expect(corto('Ñ')).toBe('Los dos meñiques');
    expect(corto('ü')).toBe('Diéresis: los dos meñiques');
    expect(corto('a', 1)).toBe('Aquí va la A: meñique izquierdo');
    expect(corto('a', 3)).toBe('Te espero: la A, meñique izquierdo');
    expect(corto('E', 1)).toBe('Aquí, E con Mayús: corazón izquierdo');
    expect(corto('?', 3)).toBe('Te espero: «?» con Mayús, meñique derecho');
    expect(corto('d')).toBe('d · corazón izquierdo');
    expect(corto('á')).toBe('Acento · meñique derecho');
    expect(corto(' ')).toBe('Espacio · pulgar');
    expect(corto('á', 1)).toBe('Aquí, el acento: meñique derecho');
    expect(corto('á', 1, 1)).toBe('Ahora la A: meñique izquierdo');
  });

  it('con la letra grande tampoco falta nunca el dedo', () => {
    for (const [ch, pasos] of indice) {
      for (const seguidos of [0, 1, 3]) {
        const mano = pasos[0].finger === 'thumb' ? 'pulgar' : FINGER_NAMES[pasos[0].finger].split(' ')[0];
        expect(titulo(ch, 0, { corta: true, seguidos }).toLowerCase(), ch).toMatch(new RegExp(`${mano}|los dos meñiques`));
      }
    }
  });

  it('nunca reprende, en ningún carácter ni a ningún tamaño', () => {
    for (const ch of indice.keys()) {
      for (const seguidos of [0, 1, 3]) {
        for (const corta of [false, true]) {
          const p = pistaDe(datos(ch, 0, { seguidos, corta }));
          expect(p.titulo).not.toBe('');
          expect(`${p.titulo} ${p.descripcion}`).not.toMatch(/error|fall|mal\b|incorrect|equivoc|undefined/i);
        }
      }
    }
  });

  it('Bloq Mayús manda sobre todo lo demás', () => {
    expect(titulo('a', 0, { bloqMayus: true, seguidos: 4 }))
      .toBe('Bloq Mayús está puesto: púlsala una vez para quitarla');
  });

  it('en letra doble el anuncio cambia', () => {
    expect(anuncioDe(datos('l'), false)).toBe('«l» con el anular derecho');
    expect(anuncioDe(datos('l'), true)).toBe('Otra vez l, con el anular derecho');
  });
});
