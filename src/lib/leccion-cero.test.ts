import { describe, it, expect } from 'vitest';
import { esRespuesta, PASOS, REPOSO } from './leccion-cero';
import { ES_ISO } from './keyboard/layouts';

const CODES = new Set(ES_ISO.rows.flat().map((k) => k.code));

describe('lección cero', () => {
  it('toda tecla señalada existe en el teclado', () => {
    // Un code mal escrito no daría error de compilación: se quedaría sin
    // resaltar y nadie se enteraría.
    for (const paso of PASOS) {
      for (const code of paso.guia) {
        expect(CODES.has(code), `${code} no existe (paso "${paso.titulo}")`).toBe(true);
      }
    }
  });

  it('toda tecla que se pide se puede pulsar de verdad', () => {
    // Esta es la grave: si el code no existe, el paso no se completa nunca y
    // el alumno se queda encallado con la única salida de saltarlo.
    for (const paso of PASOS) {
      for (const p of [...(paso.pide ?? []), ...(paso.palabra ?? [])]) {
        expect(CODES.has(p.code), `${p.code} no existe (paso "${paso.titulo}")`).toBe(true);
      }
    }
  });

  it('el dedo que se indica es el que el teclado asigna a esa tecla', () => {
    const porCode = new Map(ES_ISO.rows.flat().map((k) => [k.code, k.finger]));
    for (const paso of PASOS) {
      for (const p of [...(paso.pide ?? []), ...(paso.palabra ?? [])]) {
        expect(p.dedo, `${p.code} en "${paso.titulo}"`).toBe(porCode.get(p.code));
      }
    }
  });

  it('la fila de reposo son ocho teclas y coincide con la del teclado', () => {
    expect(REPOSO).toHaveLength(8);
    const home = ES_ISO.rows.flat().filter((k) => k.home).map((k) => k.code);
    expect([...REPOSO].sort()).toEqual([...home].sort());
  });

  it('enseña los relieves de la F y la J, que es el truco entero', () => {
    const texto = PASOS.map((p) => p.cuerpo.join(' ')).join(' ');
    expect(texto).toMatch(/relieve/i);
    const paso = PASOS.find((p) => /relieve/.test(p.titulo) && p.pide?.some((x) => x.code === 'KeyF'));
    expect(paso, 'ningún paso hace probar la F').toBeTruthy();
    expect(paso!.pide!.map((x) => x.code)).toContain('KeyJ');
  });

  it('la fila de reposo se comprueba entera, las ocho teclas', () => {
    expect(PASOS.some((p) => p.pide?.map((x) => x.code).join() === REPOSO.join())).toBe(true);
  });

  it('la palabra para equivocarse es corta y solo usa la fila de reposo', () => {
    const { palabra } = PASOS.find((p) => p.palabra)!;
    expect(palabra!.length).toBeGreaterThanOrEqual(3);
    expect(palabra!.length).toBeLessThanOrEqual(4);
    for (const l of palabra!) expect(REPOSO).toContain(l.code);
  });

  it('cuenta que al fallar no hay que borrar, que hay Retroceso y que Esc pausa', () => {
    const texto = PASOS.find((p) => p.palabra)!.cuerpo.join(' ');
    expect(texto).toMatch(/no hay que borrar nada/);
    expect(texto).toMatch(/Retroceso/);
    expect(texto).toMatch(/Esc.*pausa/);
  });

  it('cada parte señalada en la postura tiene su frase', () => {
    for (const p of PASOS) expect(p.marcas?.length ?? 0).toBeLessThanOrEqual(p.cuerpo.length);
  });

  it('los modificadores, sus combinaciones y Tab no son una respuesta', () => {
    const tecla = (code: string, extra = {}) =>
      esRespuesta({ code, ctrlKey: false, altKey: false, metaKey: false, ...extra });
    for (const c of ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'AltRight', 'MetaLeft', 'CapsLock', 'Tab', 'Escape', 'F5', '']) {
      expect(tecla(c), c).toBe(false);
    }
    expect(tecla('BracketRight', { ctrlKey: true })).toBe(false);
    expect(tecla('KeyF', { metaKey: true })).toBe(false);
    for (const c of ['KeyF', 'Space', 'Semicolon', 'Digit5', 'Enter']) expect(tecla(c), c).toBe(true);
  });

  it('no mide nada: ni velocidad ni puntuación', () => {
    // Es deliberado. Aquí se coloca a la persona, no se la evalúa.
    const texto = PASOS.map((p) => p.cuerpo.join(' ')).join(' ').toLowerCase();
    for (const palabra of ['puntuación', 'récord', 'velocidad por minuto']) {
      expect(texto).not.toContain(palabra);
    }
  });

  it('da un horizonte realista: semanas, un rato cada día, sin cifra ni cuenta atrás', () => {
    // El abandono llega en el tramo en que parece que no se avanza. Avisarlo
    // antes lo convierte en algo esperado en vez de en una señal de fracaso.
    const texto = PASOS.map((p) => p.cuerpo.join(' ')).join(' ');
    expect(texto).toMatch(/unas semanas, un rato cada día/);
    expect(texto).toMatch(/parezca que no avanzas/);
    const horizonte = PASOS.flatMap((p) => p.cuerpo).filter((c) => /semanas|avanzas/.test(c));
    for (const c of horizonte) expect(c).not.toMatch(/\d/);
  });

  it('todos los pasos tienen título y algo que leer', () => {
    for (const paso of PASOS) {
      expect(paso.titulo.length).toBeGreaterThan(5);
      expect(paso.cuerpo.length).toBeGreaterThan(0);
      for (const p of paso.cuerpo) expect(p.length).toBeGreaterThan(20);
    }
  });
});
