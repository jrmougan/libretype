/** Personas, copias, borrado e informe, montados fuera de la aplicación. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import DatosYPersonas, { frasePara } from './DatosYPersonas.svelte';
import { LIMITES } from '../lecciones/personalizadas';
import { AlmacenMemoria, type Perfil } from '../storage/almacen';
import type { Sesion } from '../storage/progreso';

let componente: Record<string, unknown> | undefined;

afterEach(async () => {
  if (componente) await unmount(componente);
  componente = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const SESION: Sesion = {
  leccion: 'reposo', ppm: 40, pctAcierto: 95, aciertos: 38, escritos: 40, ms: 60000, terminadaEn: '2026-09-01T12:00:00.000Z',
};
const PRINCIPAL: Perfil = { id: 1, alias: 'Principal', creadoEn: '2026-01-01T00:00:00.000Z' };
const COPIA = JSON.stringify({ version: 1, sesiones: [SESION], teclas: {}, alias: 'Carmen' });

function montar(extra: Record<string, unknown> = {}) {
  const props = {
    sesiones: [SESION], teclas: new Map(), perfiles: [PRINCIPAL], activo: 1, tipoAlmacen: 'sqlite' as const,
    onCambiarPerfil: vi.fn(), onCrearPerfil: vi.fn(async () => {}), onRenombrarPerfil: vi.fn(async () => {}),
    onBorrarPerfil: vi.fn(async () => {}), onExportar: vi.fn(async () => COPIA),
    onImportar: vi.fn(async () => undefined), onBorrar: vi.fn(async () => {}), ...extra,
  };
  componente = mount(DatosYPersonas, { target: document.body, props });
  flushSync();
  return props;
}

const boton = (texto: string): HTMLButtonElement =>
  [...document.querySelectorAll('button')].find((b) => b.textContent?.replace(/\s+/g, ' ').trim() === texto)!;
const estado = (de = '.copias'): string => document.querySelector(`${de} [role="status"]`)!.textContent!.trim();
const alerta = (de = '.copias'): string => document.querySelector(`${de} [role="alert"]`)!.textContent!.trim();
const pregunta = (): Element | null => document.querySelector('.copias .confirmacion');

function elegir(archivo: File): void {
  const input = document.querySelector<HTMLInputElement>('.copias input[type="file"]')!;
  Object.defineProperty(input, 'files', { configurable: true, value: [archivo] });
  input.dispatchEvent(new Event('change', { bubbles: true }));
}
async function elegirValida(json = COPIA): Promise<void> {
  elegir(new File([json], 'c.json'));
  await vi.waitFor(() => expect(pregunta()).not.toBeNull());
}
function escape(): KeyboardEvent {
  const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
  (document.activeElement ?? document.body).dispatchEvent(e);
  flushSync();
  return e;
}

describe('exportar', () => {
  it('sin sesiones no hay nada que exportar', () => {
    montar({ sesiones: [] });
    expect(boton('Exportar copia de seguridad').disabled).toBe(true);
  });

  it('guarda la copia y lo dice en una región que ya existía', async () => {
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const { onExportar } = montar();
    expect(estado()).toBe('');
    boton('Exportar copia de seguridad').click();
    await vi.waitFor(() => expect(estado()).toBe('Copia de seguridad exportada correctamente.'));
    expect(onExportar).toHaveBeenCalledOnce();
  });

  it('si falla, lo dice como error', async () => {
    montar({ onExportar: async () => { throw new Error('Disco lleno.'); } });
    boton('Exportar copia de seguridad').click();
    await vi.waitFor(() => expect(alerta()).toBe('Disco lleno.'));
  });
});

describe('elegir un fichero', () => {
  it.each([
    ['una llave suelta', new File(['{'], 'c.json'), 'no es una copia de seguridad'],
    ['un fichero vacío', new File([], 'c.json'), 'está vacío'],
    ['una imagen', new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])], 'foto.png'), 'no es una copia de seguridad'],
    ['unas teclas dañadas', new File(['{"sesiones":[],"teclas":[1]}'], 'c.json'), 'dañados'],
  ])('%s se rechaza al momento, sin preguntar nada', async (_que, archivo, motivo) => {
    const { onImportar } = montar();
    elegir(archivo);
    await vi.waitFor(() => expect(alerta()).toContain(motivo));
    expect(alerta()).not.toMatch(/iterable|JSON/);
    expect(pregunta()).toBeNull();
    expect(onImportar).not.toHaveBeenCalled();
  });

  it('uno demasiado grande no se llega a leer', async () => {
    montar();
    const archivo = new File(['{}'], 'c.json');
    Object.defineProperty(archivo, 'size', { value: LIMITES.copiaBytes + 1 });
    const leer = vi.spyOn(archivo, 'text');
    elegir(archivo);
    await vi.waitFor(() => expect(alerta()).toContain('demasiado grande'));
    expect(leer).not.toHaveBeenCalled();
  });

  it('de una copia válida dice de quién es, cuánto trae y de cuándo, antes de tocar nada', async () => {
    const { onImportar } = montar();
    await elegirValida();
    expect(document.querySelector('#copia-frase')?.textContent).toMatch(/^Copia de Carmen: 1 práctica, del 1 de septiembre/);
    expect(onImportar).not.toHaveBeenCalled();
    const botones = [...pregunta()!.querySelectorAll('button')];
    expect(botones.map((b) => b.textContent)).toEqual(['Combinar', 'Sustituir lo que hay', 'Cancelar']);
    expect(botones.map((b) => b.classList.contains('primario'))).toEqual([true, false, false]);
    await tick();
    expect(document.activeElement).toBe(boton('Cancelar'));
  });

  it('un fichero malo después de uno bueno retira la pregunta del bueno', async () => {
    montar();
    await elegirValida();
    elegir(new File(['{'], 'c.json'));
    await vi.waitFor(() => expect(alerta()).not.toBe(''));
    expect(pregunta()).toBeNull();
  });

  it('la frase cuenta bien con una, con ninguna, sin alias y de otro año', () => {
    const hoy = new Date('2026-12-30T12:00:00Z');
    const r = { alias: 'Carmen', sesiones: 42, ultimaSesion: '2026-12-12T10:00:00.000Z', leccionesPropias: 0 };
    expect(frasePara(r, hoy)).toBe('Copia de Carmen: 42 prácticas, la última del 12 de diciembre.');
    expect(frasePara({ ...r, ultimaSesion: '2025-12-12T10:00:00.000Z' }, hoy)).toContain('del 12 de diciembre de 2025');
    expect(frasePara({ alias: null, sesiones: 0, ultimaSesion: null, leccionesPropias: 2 }, hoy))
      .toBe('Copia sin nombre: sin ninguna práctica. Trae también 2 lecciones propias.');
  });
});

describe('importar', () => {
  it.each([['Combinar', 'combinar'], ['Sustituir lo que hay', 'sustituir']])('«%s» llama con ese modo', async (texto, modo) => {
    const { onImportar } = montar();
    await elegirValida();
    boton(texto).click();
    await vi.waitFor(() => expect(estado()).toMatch(/combinada|con éxito/));
    expect(onImportar).toHaveBeenCalledWith(COPIA, modo);
    await vi.waitFor(() => expect(document.activeElement).toBe(boton('Importar copia de seguridad')));
  });

  it.each([[3, 'Se han añadido 3 prácticas.'], [0, 'No traía ninguna práctica que no estuviera ya.']])(
    'combinar dice cuántas ha añadido: %i', async (sesionesNuevas, frase) => {
      montar({ onImportar: async () => ({ leccionesSinSitio: 0, sesionesNuevas }) });
      await elegirValida();
      boton('Combinar').click();
      await vi.waitFor(() => expect(estado()).toContain(frase));
    });

  it('combinar en un almacén de verdad no duplica lo que ya estaba', async () => {
    const almacen = new AlmacenMemoria();
    await almacen.guardar(SESION);
    montar({ onImportar: (json: string, modo: 'combinar' | 'sustituir') => almacen.importar(json, modo) });
    await elegirValida(JSON.stringify({
      version: 1, sesiones: [SESION, { ...SESION, terminadaEn: '2026-09-02T12:00:00.000Z' }], teclas: {},
    }));
    boton('Combinar').click();
    await vi.waitFor(() => expect(estado()).toContain('Se ha añadido una práctica.'));
    expect(await almacen.leerTodas()).toHaveLength(2);
  });

  it('un doble clic solo importa una vez, y mientras dura no responde nada de alrededor', async () => {
    let acabar = (): void => {};
    const { onImportar } = montar({ onImportar: vi.fn(() => new Promise<void>((r) => { acabar = r; })) });
    await elegirValida();
    const b = boton('Sustituir lo que hay');
    b.click();
    b.click();
    flushSync();
    expect(onImportar).toHaveBeenCalledTimes(1);
    expect(estado()).toContain('Importando');
    for (const x of pregunta()!.querySelectorAll('button')) expect(x.disabled).toBe(true);
    for (const t of ['Importar copia de seguridad', 'Exportar copia de seguridad', 'Borrar progreso']) expect(boton(t).disabled, t).toBe(true);
    // Y Escape tampoco se lleva el panel que va a decir cómo ha ido.
    expect(escape().defaultPrevented).toBe(true);
    acabar();
    await vi.waitFor(() => expect(estado()).toContain('con éxito'));
    expect(boton('Importar copia de seguridad').disabled).toBe(false);
  });

  it('si falla, lo dice y se puede volver a intentar', async () => {
    montar({ onImportar: () => Promise.reject(new Error('Tu historial sigue como estaba.')) });
    await elegirValida();
    boton('Combinar').click();
    await vi.waitFor(() => expect(alerta()).toContain('sigue como estaba'));
    expect(estado()).toBe('');
    expect(boton('Importar copia de seguridad').disabled).toBe(false);
  });

  it('Escape cancela la pregunta y nada más', async () => {
    montar();
    await elegirValida();
    expect(escape().defaultPrevented).toBe(true);
    expect(pregunta()).toBeNull();
    await vi.waitFor(() => expect(document.activeElement).toBe(boton('Importar copia de seguridad')));
    // Sin nada abierto, Escape vuelve a ser del panel.
    expect(escape().defaultPrevented).toBe(false);
  });
});

describe('borrar el progreso', () => {
  it('el foco va a Cancelar; Escape cancela solo eso y lo devuelve', async () => {
    const { onBorrar } = montar();
    boton('Borrar progreso').click();
    await tick();
    await tick();
    expect(document.activeElement).toBe(boton('Cancelar'));
    expect(document.querySelector('.borrar .confirmacion')?.textContent).toContain('no se puede deshacer');
    expect(escape().defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(boton('Borrar progreso')));
    expect(onBorrar).not.toHaveBeenCalled();
  });

  it('al acabar lo dice en una región de estado', async () => {
    montar();
    boton('Borrar progreso').click();
    await tick();
    boton('Sí, borrar').click();
    await vi.waitFor(() => expect(estado('.borrar')).toBe('Progreso borrado. Tus lecciones siguen aquí.'));
    expect(alerta('.borrar')).toBe('');
  });

  it('si falla lo dice, y no afirma que se ha borrado', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    montar({ onBorrar: () => Promise.reject(new Error('disco')) });
    boton('Borrar progreso').click();
    await tick();
    boton('Sí, borrar').click();
    await vi.waitFor(() => expect(alerta('.borrar')).toContain('No se ha podido borrar'));
    expect(estado('.borrar')).toBe('');
    await vi.waitFor(() => expect(document.activeElement).toBe(boton('Borrar progreso')));
  });
});

describe('avisos del almacén', () => {
  it('con la base de datos caída lo dice y no deja gestionar personas', () => {
    montar({ errorAlmacen: true, tipoAlmacen: 'local' });
    expect(document.querySelector('.datos')?.textContent).toContain('No se ha podido abrir la base de datos');
    expect(document.querySelector('.perfiles')).toBeNull();
    expect(document.body.textContent).not.toContain('en este navegador');
  });

  it('en el navegador dice dónde se guarda, y en el escritorio no hace falta', async () => {
    montar({ tipoAlmacen: 'local' });
    expect(document.body.textContent).toContain('Tu progreso se guarda en este navegador');
    await unmount(componente!);
    componente = undefined;
    montar();
    expect(document.body.textContent).not.toContain('en este navegador');
  });
});
