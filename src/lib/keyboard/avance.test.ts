import { describe, it, expect } from 'vitest';
import { avanzar, AVANCE_INICIAL, estadosDe, recontar, type Avance, type Teclado } from './avance';
import { TypingEngine } from './engine';
import {
  LINUX_ACUTE_A, MACOS_ACUTE_A, MACOS_ACUTE_CANCELLED, MACOS_DIAERESIS_U,
  WINDOWS_ACUTE_A, WINDOWS_ACUTE_CANCELLED, replay,
} from './traces';
import { conFallos } from '../../pruebas/teclear';

/** Pasa por cada valor del campo, como lo haría quien teclea y borra. */
function pasar(objetivo: string, valores: string[], teclado?: Teclado, desde: Avance = AVANCE_INICIAL) {
  const decididas: [number, boolean][] = [];
  let a = desde;
  for (const v of valores) {
    a = avanzar(a, v, objetivo, teclado);
    decididas.push(...a.decididas.map((d): [number, boolean] => [d.pos, d.acierto]));
    expect(a.pos).toBeLessThanOrEqual(objetivo.length);
  }
  return { a, decididas };
}
/** Todos los prefijos de lo tecleado, de uno en uno. */
const tecla = (texto: string): string[] => [...texto].map((_, i) => texto.slice(0, i + 1));

describe('el cursor espera', () => {
  it('una letra repetida: termina con un solo fallo', () => {
    const { a } = pasar('casa', tecla('caasa'));
    expect(a.pos).toBe(4);
    expect(recontar(a)).toEqual({ completadas: 4, aLaPrimera: 3, intentadas: 4, acertadas: 3 });
  });

  it('una letra omitida: se queda en ella y lo anterior sigue bien', () => {
    const { a } = pasar('una casa', tecla('una cs'));
    expect(a.pos).toBe(5);
    expect(a.seguidos).toBe(1);
    expect(estadosDe(a, 'una casa'))
      .toEqual(['correct', 'correct', 'correct', 'correct', 'correct', 'current', 'pending', 'pending']);
  });

  it('diez teclas equivocadas en el mismo sitio son un fallo', () => {
    const { a, decididas } = pasar('as', tecla('xxxxxxxxxxas'));
    expect(decididas).toEqual([[0, false], [1, true]]);
    expect(recontar(a)).toEqual({ completadas: 2, aLaPrimera: 1, intentadas: 2, acertadas: 1 });
  });

  it('borrar lo equivocado no mueve la posición; borrar lo bueno la retrocede una', () => {
    const { a } = pasar('casa', ['c', 'ca', 'cax']);
    expect([a.pos, a.seguidos]).toEqual([2, 1]);
    const sinX = avanzar(a, 'ca', 'casa');
    expect([sinX.pos, sinX.seguidos]).toEqual([2, 0]);
    expect(avanzar(sinX, 'c', 'casa').pos).toBe(1);
  });

  it('borrar y repetir no suma aciertos ni fallos', () => {
    // La c salió bien a la primera: fallarla después de borrarla no cambia nada. Y
    // la a, que falló, no se convierte en acierto por volver a pasar.
    const { a, decididas } = pasar('ca', ['c', '', 'x', '', 'c', 'cx', 'c', 'ca', 'c', 'ca']);
    expect(decididas).toEqual([[0, true], [1, false]]);
    expect(recontar(a)).toEqual({ completadas: 2, aLaPrimera: 1, intentadas: 2, acertadas: 1 });
  });

  it('borrar hacia atrás no toca la precisión', () => {
    const { a } = pasar('casa', ['c', 'cx', 'cxa', 'cx', 'c', '']);
    expect(recontar(a)).toEqual({ completadas: 0, aLaPrimera: 0, intentadas: 2, acertadas: 1 });
  });

  it('lo que sobra después de la última posición no cuenta', () => {
    const { a } = pasar('as', ['asdf']);
    expect([a.pos, a.leidos]).toEqual([2, 2]);
  });

  it('marca lo superado tras fallar aparte de lo limpio', () => {
    const { a } = pasar('casa', tecla('cxas'));
    expect(estadosDe(a, 'casa')).toEqual(['correct', 'corrected', 'correct', 'current']);
  });

  it('acepta el objetivo vacío', () => {
    expect(estadosDe(AVANCE_INICIAL, '')).toEqual([]);
  });

  it('el ayudante de los tests falla cada letra una vez, también la x', () => {
    const { a } = pasar('taxi', tecla(conFallos('taxi')));
    expect(recontar(a)).toEqual({ completadas: 4, aLaPrimera: 0, intentadas: 4, acertadas: 0 });
  });
});

describe('con las trazas reales de los motores', () => {
  /** Reproduce la traza en un campo y devuelve el avance tras cada evento. */
  function reproducir(traza: Parameters<typeof replay>[1], objetivo: string) {
    const campo = document.createElement('textarea');
    let a = AVANCE_INICIAL;
    const motor = new TypingEngine(campo, { text: (s) => { a = avanzar(a, s.committed, objetivo); } });
    const pasos: { pos: number; componiendo: boolean }[] = [];
    replay(campo, traza, () => pasos.push({ pos: a.pos, componiendo: motor.composing }));
    motor.destroy();
    return { a, pasos };
  }

  it.each([MACOS_ACUTE_A, LINUX_ACUTE_A, WINDOWS_ACUTE_A])('$platform: á, y a medias no avanza', (traza) => {
    const { a, pasos } = reproducir(traza, 'ás');
    expect(pasos.filter((p) => p.componiendo).length).toBeGreaterThan(0);
    expect(pasos.filter((p) => p.componiendo).every((p) => p.pos === 0)).toBe(true);
    expect(a.pos).toBe(1);
    expect(a.primera).toEqual([true]);
  });

  it('macOS: la diéresis igual', () => {
    expect(reproducir(MACOS_DIAERESIS_U, 'ü').a.primera).toEqual([true]);
  });

  it.each([MACOS_ACUTE_CANCELLED, WINDOWS_ACUTE_CANCELLED])('$platform: el acento cancelado es un fallo, no dos', (traza) => {
    const { a } = reproducir(traza, 'ás');
    expect(a.pos).toBe(0);
    expect(a.primera).toEqual([false]);
  });
});

describe('Bloq Mayús', () => {
  it('si lo dice el sistema, esas letras ni fallan ni avanzan', () => {
    const { a, decididas } = pasar('la casa', tecla('LA CASA'), { bloqMayus: true });
    expect([a.pos, a.seguidos]).toEqual([0, 0]);
    expect(decididas).toEqual([]);
    // Al quitarlo, lo que entró antes sigue sin ser un fallo.
    const luego = pasar('la casa', ['LA CASAl', 'LA CASAla'], {}, a);
    expect(luego.a.pos).toBe(2);
    expect(luego.decididas).toEqual([[0, true], [1, true]]);
  });

  it('no disculpa lo que no tiene que ver: un número por otro es un fallo', () => {
    expect(pasar('12', ['2'], { bloqMayus: true }).decididas).toEqual([[0, false]]);
  });

  it.each([['LA', 'la palabra seguida'], ['LL', 'la misma tecla otra vez']])(
    'sin que el sistema lo diga, se deduce de dos seguidas: %s (%s)', (escrito) => {
      const { a, decididas } = pasar('la', tecla(escrito));
      expect(a.bloqPresunto).toBe(true);
      expect(decididas).toEqual([]);
      expect(a.seguidos).toBe(0);
      const luego = pasar('la', [`${escrito}l`], {}, a);
      expect(luego.a.bloqPresunto).toBe(false);
      expect(luego.a.pos).toBe(1);
    });

  it('una sola mayúscula de más es un fallo, se siga o se borre', () => {
    expect(pasar('la', ['L', 'Ll']).decididas).toEqual([[0, false]]);
    expect(pasar('la', ['L', '', 'l']).decididas).toEqual([[0, false]]);
    expect(pasar('la', ['L', 'Lk']).decididas).toEqual([[0, false]]);
  });

  it('con Mayús pulsada, o sin pulsarla donde toca, no es Bloq Mayús', () => {
    expect(pasar('la', tecla('LA'), { mayus: true }).a.bloqPresunto).toBe(false);
    const olvido = pasar('Ella', tecla('ee'));
    expect(olvido.a.bloqPresunto).toBe(false);
    expect(olvido.decididas).toEqual([[0, false]]);
  });
});
