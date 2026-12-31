import { afterEach, describe, expect, it, vi } from 'vitest';
import { Intento, sesionDe, STATS_CERO } from './intento.svelte';
import { ES_ISO } from './keyboard/layouts';
import type { Almacen } from './storage/almacen';

const STATS = { wpm: 20, accuracy: 95, correct: 19, typed: 20, elapsedMs: 12000.4 };
const SESION = sesionDe('reposo', STATS, new Date('2026-11-04T10:00:00.000Z'));
const almacen = (o: Partial<Almacen> = {}): Almacen =>
  ({ guardar: vi.fn(async () => {}), guardarTeclas: vi.fn(async () => {}), ...o }) as unknown as Almacen;

afterEach(() => vi.restoreAllMocks());

describe('el intento en curso', () => {
  it('la sesión sale de las métricas, con los milisegundos enteros', () => {
    expect(SESION).toEqual({
      leccion: 'reposo', ppm: 20, pctAcierto: 95, aciertos: 19, escritos: 20, ms: 12000,
      terminadaEn: '2026-11-04T10:00:00.000Z',
    });
  });

  it('descartar lo deja todo como antes de empezar', () => {
    const i = new Intento();
    i.cargarTeclas(new Map([['KeyA', { intentos: 5, aciertos: 5, msTotal: 1000 }]]));
    i.anotar('KeyA', false, 200, true);
    i.anotar('KeyS', false, 200, true);
    i.pausado = true;
    i.stats = STATS;
    i.descartar();
    expect([...i.teclas]).toEqual([['KeyA', { intentos: 5, aciertos: 5, msTotal: 1000 }]]);
    expect(i.balance(ES_ISO).costaron).toEqual([]);
    expect([i.pausado, i.stats, i.resultado]).toEqual([false, STATS_CERO, null]);
  });

  it('lo que no sirve para el dominio cuenta como fallo del intento, pero no toca las teclas', () => {
    const i = new Intento();
    i.anotar('KeyA', false, 200, false);
    i.anotar('KeyA', false, 200, false);
    expect(i.teclas.size).toBe(0);
    expect(i.balance(ES_ISO).costaron).toHaveLength(1);
  });

  it('una tecla que se acaba de dominar no sale entre las que costaron, aunque haya fallado', () => {
    const i = new Intento();
    for (let n = 0; n < 40; n++) i.anotar('KeyA', n !== 3 && n !== 7, 200, true);
    i.anotar('KeyS', false, 200, true);
    i.anotar('KeyS', false, 200, true);
    const b = i.balance(ES_ISO);
    expect(b.dominadas).toEqual(['KeyA']);
    expect(b.costaron.map((t) => t.code)).toEqual(['KeyS']);
  });

  it('una mayúscula con tilde son dos pulsaciones y un solo fallo', () => {
    const i = new Intento();
    i.anotar('Quote', false, 200, true, 'Á', 0);
    i.anotar('KeyA', false, 200, true, 'Á', 1);
    expect(i.balance(ES_ISO).costaron).toEqual([]);
    // Y no dicen nada de si se sabe dónde está la letra.
    expect(i.teclas.size).toBe(0);
    i.anotar('KeyL', false, 200, true, 'L', 0);
    expect(i.balance(ES_ISO).costaron).toMatchObject([{ nombre: 'las mayúsculas', fallos: 2 }]);
    // En minúscula, las dos teclas, como siempre.
    const j = new Intento();
    for (let n = 0; n < 2; n++) { j.anotar('Quote', false, 200, true, 'á', 0); j.anotar('KeyA', false, 200, true, 'á', 1); }
    expect(j.balance(ES_ISO).costaron.map((t) => t.code)).toEqual(['KeyA', 'Quote']);
    expect(j.balance(ES_ISO, 'áéíóú').costaron.map((t) => t.code)).toEqual(['Quote', 'KeyA']);
  });

  it('fallar las mayúsculas no le quita la soltura a ninguna letra', () => {
    const i = new Intento();
    i.cargarTeclas(new Map([['KeyL', { intentos: 30, aciertos: 30, msTotal: 9000 }]]));
    for (let n = 0; n < 20; n++) i.anotar('KeyL', false, 300, true, 'L', 0);
    expect(i.teclas.get('KeyL')).toEqual({ intentos: 30, aciertos: 30, msTotal: 9000 });
    expect(i.balance(ES_ISO).costaron).toMatchObject([{ nombre: 'las mayúsculas' }]);
  });

  it('fallar el euro no le quita la soltura a la E', () => {
    const i = new Intento();
    i.cargarTeclas(new Map([['KeyE', { intentos: 30, aciertos: 30, msTotal: 9000 }]]));
    for (let n = 0; n < 20; n++) i.anotar('KeyE', false, 300, true, '€', 0);
    expect(i.teclas.get('KeyE')).toEqual({ intentos: 30, aciertos: 30, msTotal: 9000 });
    expect(i.balance(ES_ISO).costaron).toMatchObject([{ nombre: 'el euro' }]);
  });

  it('un signo nuevo que solo sale una vez y se falla, se nombra; uno que se acierta después, no', () => {
    const i = new Intento();
    i.anotar('Period', false, 300, true, ':', 0);
    expect(i.balance(ES_ISO).costaron).toEqual([]);
    expect(i.balance(ES_ISO, ':;').costaron).toMatchObject([{ nombre: 'los dos puntos' }]);
    i.anotar('Period', true, 300, true, ':', 0);
    expect(i.balance(ES_ISO, ':;').costaron).toEqual([]);
  });

  it('una tecla que pasa a punto sin que se haya dicho, se dice en el siguiente resultado', async () => {
    const i = new Intento();
    const acabar = async (dicho: boolean) => {
      const balance = i.balance(ES_ISO);
      i.resultado = { ...balance, stats: STATS_CERO, record: false, superadaAntes: false, mejora: false };
      i.logroDicho(dicho);
      await i.guardar(null);
      return balance.dominadas;
    };
    for (let n = 0; n < 10; n++) i.anotar('KeyA', true, 200, true, 'a', 0);
    expect(await acabar(false)).toEqual(['KeyA']);
    expect(await acabar(true)).toEqual(['KeyA']);
    expect(await acabar(true)).toEqual([]);
  });

  it('cuenta los espacios aparte, y un intento nuevo empieza de cero', () => {
    const i = new Intento();
    for (let n = 0; n < 4; n++) { i.anotar('KeyA', true, 200, true); i.anotar('Space', true, 200, true); }
    expect(i.balance(ES_ISO)).toMatchObject({ mejor: 'la A', espacios: 4 });
    i.descartar();
    expect(i.balance(ES_ISO)).toMatchObject({ mejor: null, espacios: 0 });
  });

  it('tras guardar, descartar ya no pierde lo practicado', async () => {
    const i = new Intento();
    const a = almacen();
    i.anotar('KeyA', true, 200, true);
    await i.guardar(a, SESION);
    i.descartar();
    expect(i.teclas.get('KeyA')?.intentos).toBe(1);
    expect(a.guardar).toHaveBeenCalledExactlyOnceWith(SESION);
  });

  it('lo que se teclea mientras se guarda es del intento siguiente y no se cuela en disco', async () => {
    const i = new Intento();
    let seguir = (): void => {};
    const guardarTeclas = vi.fn(async (_t: ReadonlyMap<string, unknown>) => {});
    const a = almacen({ guardar: () => new Promise<void>((r) => { seguir = r; }), guardarTeclas });
    i.anotar('KeyA', true, 200, true);
    const guardado = i.guardar(a, SESION);
    i.descartar();
    i.anotar('KeyS', true, 200, true);
    seguir();
    await guardado;
    expect([...guardarTeclas.mock.calls[0][0].keys()]).toEqual(['KeyA']);
  });

  it('un guardado que falla se cuenta y no lanza', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const i = new Intento();
    await i.guardar(almacen({ guardar: async () => { throw new Error('lleno'); } }), SESION);
    expect(i.errorGuardado).toBe(true);
    await i.guardar(almacen(), SESION);
    expect(i.errorGuardado).toBe(false);
  });
});
