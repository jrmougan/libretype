/**
 * A dónde se llega al abrir, y qué pasa cuando algo falla. Es lo que decide si la
 * aplicación orienta o suelta a alguien dentro de un ejercicio.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import App from './App.svelte';
import { catalogo } from './lib/lecciones/catalogo';
import { guardar, POR_DEFECTO } from './lib/preferencias';
import { AlmacenLocal } from './lib/storage/almacen';
import { abrirEsteEquipo, abrirPanel, boton, elegir, estado, irAInicio, queToca, saltarPresentacion, seguir, tarjeta, tituloPractica } from './pruebas/navegar';

/** El componente que se rompe a propósito, para ver qué queda en pantalla. */
const romper = vi.hoisted(() => ({ si: false }));
vi.mock('./lib/lecciones/teclas-nuevas', async (original) => {
  const real = await original<typeof import('./lib/lecciones/teclas-nuevas')>();
  return {
    ...real,
    teclasNuevas: (...a: Parameters<typeof real.teclasNuevas>) => {
      if (romper.si) throw new Error('roto a propósito');
      return real.teclasNuevas(...a);
    },
  };
});

const L = catalogo.principal.lecciones;
const sesion = (leccion: string, pctAcierto = 95) => ({
  leccion, pctAcierto, ppm: 20, aciertos: 95, escritos: 100, ms: 60000, terminadaEn: '2026-11-01T10:00:00.000Z',
});

let app: ReturnType<typeof App> | null = null;

async function abrir(sesiones: unknown[] = [], ultimaLeccion?: string): Promise<void> {
  if (sesiones.length) localStorage.setItem('libretype.sesiones', JSON.stringify(sesiones));
  guardar({ ...POR_DEFECTO, tono: 'sobrio', ultimaLeccion });
  await reabrir();
}

/** Como cerrar la aplicación y volver a abrirla: lo de disco se queda. */
async function reabrir(): Promise<void> {
  if (app) await unmount(app);
  document.body.replaceChildren();
  app = mount(App, { target: document.body });
  await vi.waitFor(() => expect(document.querySelector('.inicio, .cero, .rota')).not.toBeNull());
  await tick();
}

const foco = (): string | undefined => document.activeElement?.textContent?.trim();
const paso = (): string | null | undefined => document.querySelector('.cero h2')?.textContent;
const avanzar = async (): Promise<void> => {
  (boton('Siguiente') ?? boton('Saltar esta comprobación')).click();
  await tick();
};

beforeEach(() => {
  localStorage.clear();
  romper.si = false;
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.open = true; }) },
    close: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.open = false; }) },
  });
});

afterEach(async () => {
  if (app) await unmount(app);
  app = null;
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

describe('al abrir', () => {
  it('con las dos primeras superadas sale Inicio, con el foco en seguir con la tercera', async () => {
    await abrir([sesion(L[0].id), sesion(L[1].id)], L[1].id);
    expect(foco()).toBe('Seguir con la lección 3');
    expect(queToca()).toBe(L[2].title);
    await seguir();
    expect(tituloPractica()).toBe(L[2].title);
    expect(document.activeElement).toBe(document.querySelector('textarea.capture'));
  });

  it('una sola acción principal, y el avance se dice en lecciones y en nada más', async () => {
    await abrir([sesion(L[0].id), sesion(L[1].id)]);
    expect(document.querySelectorAll('.inicio .primario')).toHaveLength(1);
    expect(document.querySelector('.avance')?.textContent).toBe('Llevas 2 de 16 lecciones superadas.');
    // Sin las teclas: la lección 16 enseña el «%» y la 13, los dos puntos.
    const texto = [...document.querySelectorAll('.principal, .avance, .estado')].map((e) => e.textContent).join(' ');
    expect(texto).not.toMatch(/%|ppm|racha|puntos\b|récord/i);
  });

  it('con el curso completo propone repasar o coger soltura', async () => {
    await abrir(L.map((l) => sesion(l.id)));
    expect(foco()).toBe('Repasar lo aprendido');
    expect(document.querySelector('.principal')?.textContent).toContain('Coger soltura');
    expect(estado(L[15].id)).toBe('Superada');
  });

  it('las cerradas se enfocan, y enfocarlas no cambia nada', async () => {
    await abrir([sesion(L[0].id)]);
    const antes = document.querySelector('.inicio')!.textContent;
    for (const l of L) {
      tarjeta(l.id).focus();
      flushSync();
      expect(document.activeElement).toBe(tarjeta(l.id));
    }
    expect(document.querySelector('.inicio')!.textContent).toBe(antes);
  });
});

describe('la lección cero no se repite', () => {
  it('terminarla y dejar la primera lección a medias lleva a Inicio al volver', async () => {
    await abrir();
    while (!boton('Ir a la primera lección')) await avanzar();
    boton('Ir a la primera lección').click();
    await vi.waitFor(() => expect(document.querySelector('.presentacion')).not.toBeNull());
    await saltarPresentacion();
    expect(tituloPractica()).toBe(L[0].title);
    await reabrir();
    expect(document.querySelector('.cero')).toBeNull();
    expect(foco()).toBe('Empezar');
  });

  it('dejada en el tercer paso, vuelve al tercero', async () => {
    await abrir();
    await avanzar();
    await avanzar();
    const tercero = paso();
    await reabrir();
    expect(paso()).toBe(tercero);
    expect(tercero).not.toBe('');
  });

  it('irse a Inicio es saltársela: no vuelve sola, y al abrirla sigue por su paso', async () => {
    await abrir();
    await avanzar();
    const segundo = paso();
    await irAInicio();
    expect(document.querySelector('.camino')?.textContent).toContain('vas por el paso 2');
    await reabrir();
    expect(document.querySelector('.inicio')).not.toBeNull();
    await elegir('cero');
    expect(paso()).toBe(segundo);
  });
});

describe('cuando algo falla', () => {
  it('un error al pintar enseña cómo salir, y «Volver al inicio» funciona', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    romper.si = true;
    await abrir([sesion(L[0].id)]);
    const rota = document.querySelector('.rota')!;
    expect(rota.textContent).toContain('Algo ha fallado');
    expect(rota.textContent).toContain('Lo que ya estaba guardado sigue aquí');
    expect(foco()).toBe('Volver al inicio');
    expect(boton('Guardar una copia')).toBeDefined();
    expect(boton('Ajustes')).toBeDefined();

    // Si sigue roto, se queda en la misma pantalla y no en una en blanco.
    boton('Volver al inicio').click();
    await vi.waitFor(() => expect(document.querySelector('.rota')).not.toBeNull());

    romper.si = false;
    boton('Volver al inicio').click();
    await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
    expect(foco()).toBe('Seguir con la lección 2');
  });

  it('si no se puede borrar el progreso, el panel lo dice en vez de cerrarse', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await abrir([sesion(L[0].id)]);
    vi.spyOn(AlmacenLocal.prototype, 'borrarTodo').mockRejectedValue(new Error('disco lleno'));
    await abrirEsteEquipo();
    boton('Borrar progreso').click();
    flushSync();
    boton('Sí, borrar').click();
    await vi.waitFor(() => expect(document.querySelector('.borrar [role="alert"]')?.textContent).toContain('No se ha podido borrar'));
    expect(document.querySelector('.borrar [role="status"]')?.textContent?.trim()).toBe('');
    expect(JSON.parse(localStorage.getItem('libretype.sesiones')!)).toHaveLength(1);
  });

  it('con el disco sin dejar borrar, se dice y no se afirma lo contrario', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await abrir([sesion(L[0].id)]);
    await abrirEsteEquipo();
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => { throw new Error('denegado'); });
    boton('Borrar progreso').click();
    flushSync();
    boton('Sí, borrar').click();
    await vi.waitFor(() => expect(document.querySelector('.borrar [role="alert"]')?.textContent).toContain('No se ha podido borrar'));
    expect(document.querySelector('.datos')?.textContent).not.toContain('Progreso borrado');
  });
});
