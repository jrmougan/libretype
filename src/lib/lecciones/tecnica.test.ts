/**
 * Las frases que enseñan el gesto se deducen de la distribución. Aquí se comprueba
 * contra ella, para todo carácter nuevo de todo curso: una frase que nombre el dedo
 * equivocado enseña un vicio que luego cuesta meses quitar.
 */
import { describe, expect, it } from 'vitest';
import { buildIndex, ES_ISO, FINGER_NAMES, LAYOUTS } from '../keyboard/layouts';
import { catalogo } from './catalogo';
import { gestoDe, MAX_GESTOS, tecnicaDe, teclaDeReposo } from './tecnica';

const de = (id: string) => tecnicaDe(catalogo.leccion(id)!, ES_ISO);

describe('el gesto de cada tecla', () => {
  it('todo carácter nuevo de todo curso nombra su dedo y la tecla de reposo de ese dedo', () => {
    for (const layout of LAYOUTS) {
      const indice = buildIndex(layout);
      for (const l of catalogo.lecciones) {
        for (const ch of l.nuevas) {
          const frase = gestoDe(ch, layout);
          const paso = indice.get(ch)![0];
          expect(frase, `${l.id}: ${ch}`).toMatch(/\.$/);
          expect(frase, `${l.id}: ${ch}`).toContain(FINGER_NAMES[paso.finger]);
          const reposo = teclaDeReposo(paso.finger, layout)!;
          if (reposo.code !== paso.code) {
            expect(frase, `${l.id}: ${ch}`).toContain(`desde la ${reposo.base!.toUpperCase()}`);
          }
        }
      }
    }
  });

  it('dice hacia dónde se mueve el dedo', () => {
    expect(gestoDe('e', ES_ISO)).toBe('La E, con el corazón izquierdo: sube desde la D y vuelve a la D.');
    expect(gestoDe('t', ES_ISO)).toContain('sube hacia la derecha desde la F');
    expect(gestoDe('y', ES_ISO)).toContain('sube hacia la izquierda desde la J');
    expect(gestoDe('m', ES_ISO)).toContain('baja desde la J');
    expect(gestoDe('n', ES_ISO)).toContain('baja hacia la izquierda desde la J');
    expect(gestoDe('g', ES_ISO)).toContain('va hacia la derecha desde la F');
    expect(gestoDe('p', ES_ISO)).toContain('sube desde la Ñ');
    expect(gestoDe('z', ES_ISO)).toContain('baja desde la A');
    expect(gestoDe('4', ES_ISO)).toContain('sube dos filas desde la F');
    expect(gestoDe('6', ES_ISO)).toContain('sube dos filas hacia la izquierda desde la J');
    expect(gestoDe('f', ES_ISO)).toContain('es su sitio');
  });

  it('la tilde son dos pulsaciones y no se ve nada hasta la vocal', () => {
    expect(gestoDe('á', ES_ISO)).toMatch(/^La tilde, con el meñique derecho.*No se ve nada hasta la A\.$/);
    expect(gestoDe('Á', ES_ISO)).toMatch(/hasta la A con Mayús derecha\.$/);
    expect(gestoDe('ü', ES_ISO)).toMatch(/^La diéresis, con Mayús izquierda y la tilde.*hasta la U\.$/);
  });

  it('Mayús es la de la mano contraria, y AltGr va con el pulgar derecho', () => {
    expect(gestoDe('E', ES_ISO)).toContain('Mayús derecha');
    expect(gestoDe('O', ES_ISO)).toContain('Mayús izquierda');
    expect(gestoDe('@', ES_ISO)).toMatch(/pulgar derecho.*anular izquierdo/);
  });

  it('lo que la distribución no escribe no tiene gesto', () => {
    expect(gestoDe('ß', ES_ISO)).toBe('');
  });
});

describe('la técnica de una lección', () => {
  it('nunca pasa de cinco frases, y no repite ninguna', () => {
    for (const l of catalogo.lecciones) {
      const { gestos, teclas } = de(l.id);
      expect(gestos.length, l.id).toBeGreaterThan(0);
      expect(gestos.length, l.id).toBeLessThanOrEqual(MAX_GESTOS);
      expect(new Set(gestos).size, l.id).toBe(gestos.length);
      expect(teclas.size, l.id).toBeGreaterThan(0);
    }
  });

  it('en el título van las teclas, en singular o en plural', () => {
    expect(de('vocales-1').titulo).toBe('Teclas nuevas: E y O');
    expect(de('raras').titulo).toBe('Teclas nuevas: Z, X, W y la diéresis');
    expect(de('tildes').titulo).toBe('Tecla nueva: la tilde');
    expect(de('mayusculas').titulo).toBe('Tecla nueva: Mayús');
    expect(de('numeros').titulo).toBe('Teclas nuevas: números');
  });

  it('la fila de reposo va por parejas de dedos, desde los índices', () => {
    expect(de('reposo').gestos).toHaveLength(4);
    expect(de('reposo').gestos[0]).toMatch(/^La F y la J, con los índices: llevan un relieve/);
    expect(de('reposo').gestos[3]).toMatch(/^La A y la Ñ, con los meñiques/);
  });

  it('las mayúsculas son una regla, y los números se agrupan sin dejarse ninguno', () => {
    expect(de('mayusculas').gestos.join(' ')).toMatch(/mano izquierda, mantén Mayús con el meñique derecho/);
    expect([...de('mayusculas').teclas].sort()).toEqual(['ShiftLeft', 'ShiftRight']);
    const numeros = de('numeros').gestos.join(' ');
    for (const n of '1234567890') expect(numeros).toContain(`l ${n}`);
  });

  it('señala la tecla nueva y, aparte, lo que hay que mantener', () => {
    expect([...de('tildes').teclas]).toEqual(['Quote']);
    expect([...de('tildes').modificadores]).toEqual([]);
    expect([...de('simbolos').teclas]).toEqual(['Digit2', 'KeyE', 'Digit5']);
    expect([...de('simbolos').modificadores]).toEqual(['AltRight', 'ShiftRight']);
  });
});
