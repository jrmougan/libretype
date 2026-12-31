/**
 * Con SQLite caído en el escritorio se practica en el respaldo. Los perfiles de
 * verdad están en la base de datos que no se ha podido abrir, así que no se
 * pregunta ni se gestionan: se sigue con el último que practicó aquí.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import App from './App.svelte';
import { catalogo } from './lib/lecciones/catalogo';
import { guardar, POR_DEFECTO } from './lib/preferencias';
import { abrirEsteEquipo, abrirPanel, boton, elegir } from './pruebas/navegar';

vi.mock('./lib/storage/almacen', async (original) => {
  const real = await original<typeof import('./lib/storage/almacen')>();
  return { ...real, abrirAlmacen: async () => new real.AlmacenLocal(true) };
});

const LECCIONES = catalogo.principal.lecciones;
let app: ReturnType<typeof App> | null = null;

beforeEach(() => {
  localStorage.clear();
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
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

describe('practicando en el respaldo', () => {
  it('no pregunta quién practica y lo nuevo se guarda con el último perfil usado', async () => {
    guardar({ ...POR_DEFECTO, tono: 'sobrio', perfil: 3 });
    app = mount(App, { target: document.body });
    await vi.waitFor(() => expect(document.querySelector('.escena > .note')).toBeNull());
    await tick();
    expect(document.querySelector('.quien')).toBeNull();
    // Sin sesiones en el respaldo: colocación de manos, y de ahí a la primera lección.
    expect(document.querySelector('.cero')).not.toBeNull();
    await elegir(LECCIONES[0].id);

    const campo = document.querySelector<HTMLTextAreaElement>('textarea.capture')!;
    campo.value = LECCIONES[0].text;
    campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();
    // Con las claves del perfil 3: así el traspaso a SQLite sabrá de quién es.
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem('libretype.perfil.3.sesiones') ?? '[]')).toHaveLength(1));
    expect(localStorage.getItem('libretype.sesiones')).toBeNull();
  });

  it('con el almacenamiento lleno, el resultado dice que no se ha guardado', async () => {
    guardar({ ...POR_DEFECTO, tono: 'sobrio' });
    localStorage.setItem('libretype.sesiones', JSON.stringify([{
      leccion: LECCIONES[0].id, pctAcierto: 95, ppm: 20, aciertos: 95, escritos: 100, ms: 60000,
      terminadaEn: '2026-11-01T10:00:00.000Z',
    }]));
    app = mount(App, { target: document.body });
    await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
    await elegir(LECCIONES[0].id);
    const aviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const lleno = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('sin sitio', 'QuotaExceededError');
    });
    try {
      const campo = document.querySelector<HTMLTextAreaElement>('textarea.capture')!;
      // El segundo intento lleva un texto generado: se escribe el que se enseña.
      campo.value = document.getElementById(campo.getAttribute('aria-describedby')!)!
        .textContent!.replace(/^Texto: /, '');
      campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
      flushSync();
      await vi.waitFor(() => expect(document.body.textContent).toContain('No se ha podido guardar el resultado'));
      expect(JSON.parse(localStorage.getItem('libretype.sesiones')!)).toHaveLength(1);
    } finally {
      lleno.mockRestore();
      aviso.mockRestore();
    }
  });

  it('el panel de progreso avisa del respaldo y no ofrece gestionar perfiles', async () => {
    guardar({ ...POR_DEFECTO, tono: 'sobrio' });
    localStorage.setItem('libretype.sesiones', JSON.stringify([{
      leccion: LECCIONES[0].id, pctAcierto: 95, ppm: 20, aciertos: 95, escritos: 100, ms: 60000,
      terminadaEn: '2026-11-01T10:00:00.000Z',
    }]));
    app = mount(App, { target: document.body });
    await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
    // En Inicio también: sin saberlo, parece que se ha perdido todo.
    expect(document.querySelector('.inicio [role="alert"]')?.textContent).toContain('No se ha podido abrir tu progreso');
    const panel = await abrirPanel('Progreso');
    expect(panel.querySelector('[role="alert"]')?.textContent).toContain('No se ha podido abrir la base de datos');
    boton('Cerrar').click();
    await tick();
    const equipo = await abrirEsteEquipo();
    expect(equipo.querySelector('.datos')?.textContent).toContain('No se ha podido abrir la base de datos');
    expect(equipo.querySelector('.perfiles')).toBeNull();
  });
});
