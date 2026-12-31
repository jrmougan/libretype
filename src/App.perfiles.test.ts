/**
 * Perfiles en la aplicación montada: quién practica al abrir, que cada uno vea lo
 * suyo, y la gestión desde Ajustes, en «Este equipo».
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import App from './App.svelte';
import { catalogo } from './lib/lecciones/catalogo';
import { crearLeccion } from './lib/lecciones/personalizadas';
import { guardar, POR_DEFECTO, type Preferencias } from './lib/preferencias';
import { abrirEsteEquipo, abrirPanel, boton, botonTamano, elegir, elegirPropia, estado, irAInicio, queToca, seguir, tituloPractica } from './pruebas/navegar';

const politica = vi.hoisted(() => ({ actual: { actualizaciones: true, perfilPorDefecto: null as string | null } }));
vi.mock('./lib/politica', () => ({ leerPolitica: async () => politica.actual }));

const LECCIONES = catalogo.principal.lecciones;
const sesion = (leccion: string, dia = 1) => ({
  leccion, pctAcierto: 95, ppm: 20, aciertos: 95, escritos: 100, ms: 60000,
  terminadaEn: `2026-11-${String(dia).padStart(2, '0')}T10:00:00.000Z`,
});
const ANA = { id: 2, alias: 'Ana', creadoEn: '2026-11-01T10:00:00.000Z' };
const PRINCIPAL = { id: 1, alias: 'Principal', creadoEn: '2026-10-01T10:00:00.000Z' };

let app: ReturnType<typeof App> | null = null;

/** Deja el almacén local como lo dejaría un equipo con esos perfiles. */
function preparar(o: {
  perfiles?: unknown[]; principal?: unknown[]; ana?: unknown[]; prefs?: Partial<Preferencias>;
} = {}): void {
  if (o.perfiles) localStorage.setItem('libretype.perfiles', JSON.stringify(o.perfiles));
  localStorage.setItem('libretype.sesiones', JSON.stringify(o.principal ?? [sesion(LECCIONES[0].id)]));
  if (o.ana) localStorage.setItem('libretype.perfil.2.sesiones', JSON.stringify(o.ana));
  guardar({ ...POR_DEFECTO, tono: 'sobrio', ...o.prefs });
}

async function abrir(): Promise<void> {
  app = mount(App, { target: document.body });
  await vi.waitFor(() => expect(document.querySelector('.escena .note[role="status"]')).toBeNull());
  await tick();
}

const prefs = (): Preferencias => JSON.parse(localStorage.getItem('libretype.preferencias')!);
const campo = (): HTMLTextAreaElement => document.querySelector('textarea.capture')!;
const textoMostrado = (): string =>
  document.getElementById(campo().getAttribute('aria-describedby')!)!.textContent!.replace(/^Texto: /, '');

async function teclear(texto: string): Promise<void> {
  campo().value = texto;
  campo().dispatchEvent(new InputEvent('input', { bubbles: true }));
  flushSync();
  await tick();
}

beforeEach(() => {
  localStorage.clear();
  politica.actual = { actualizaciones: true, perfilPorDefecto: null };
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

describe('al abrir', () => {
  it('con un solo perfil no pregunta quién practica', async () => {
    preparar();
    await abrir();
    expect(document.querySelector('.quien')).toBeNull();
    // Con la primera superada toca la segunda: no se reabre lo que ya está hecho.
    expect(queToca()).toBe(LECCIONES[1].title);
    expect(document.querySelector('.inicio')?.textContent).not.toContain('Hola');
  });

  it('con dos perfiles pregunta, sin pedir edad, y carga el progreso del elegido', async () => {
    preparar({
      perfiles: [PRINCIPAL, ANA],
      principal: [sesion(LECCIONES[0].id)],
      ana: [sesion(LECCIONES[0].id), sesion(LECCIONES[1].id, 2), sesion(LECCIONES[2].id, 3)],
    });
    await abrir();
    const pregunta = document.querySelector('.quien')!;
    expect(pregunta.querySelector('h2')?.textContent).toBe('¿Quién practica?');
    expect(pregunta.textContent).not.toMatch(/edad|años/i);
    // Mientras no se sabe quién es, no hay lección ni progreso que enseñar.
    expect(document.querySelector('textarea.capture')).toBeNull();
    expect(document.querySelector('.inicio')).toBeNull();
    expect(boton('Progreso')).toBeUndefined();

    boton('Ana', pregunta).click();
    await vi.waitFor(() => expect(document.querySelector('.quien')).toBeNull());
    // Ana tiene superadas tres: la cuarta está abierta, y para el principal no lo estaría.
    expect(estado(LECCIONES[3].id)).toBe('Te toca');
    expect(queToca()).toBe(LECCIONES[3].title);
    expect(prefs().perfil).toBe(2);
    expect(boton('Progreso')).toBeDefined();
  });

  it('lo que se practica se guarda en el perfil elegido, no en el de al lado', async () => {
    preparar({ perfiles: [PRINCIPAL, ANA], ana: [sesion(LECCIONES[0].id)] });
    await abrir();
    boton('Ana').click();
    await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
    await seguir();
    await teclear(textoMostrado());
    await vi.waitFor(() => expect(JSON.parse(localStorage.getItem('libretype.perfil.2.sesiones')!)).toHaveLength(2));
    expect(JSON.parse(localStorage.getItem('libretype.sesiones')!)).toHaveLength(1);
  });

  it('la última lección recordada es de quien practicó el último: a otro no se le abre', async () => {
    // El principal iba por la cuarta; Ana solo tiene abierta la segunda.
    preparar({
      perfiles: [PRINCIPAL, ANA],
      principal: LECCIONES.slice(0, 3).map((l, i) => sesion(l.id, i + 1)),
      ana: [sesion(LECCIONES[0].id)],
      prefs: { perfil: 1, ultimaLeccion: LECCIONES[0].id },
    });
    await abrir();
    boton('Ana').click();
    await vi.waitFor(() => expect(queToca()).toBe(LECCIONES[1].title));
  });

  it('se puede añadir a alguien desde «¿Quién practica?» y empieza por la colocación de manos', async () => {
    preparar({ perfiles: [PRINCIPAL, ANA] });
    await abrir();
    boton('No estoy en la lista').click();
    await tick();
    const alias = document.querySelector<HTMLInputElement>('#alias-nuevo')!;
    alias.value = 'Luis';
    alias.dispatchEvent(new Event('input', { bubbles: true }));
    alias.form!.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));
    // Sin sesiones todavía: primero, dónde van las manos.
    await vi.waitFor(() => expect(document.querySelector('.cero')).not.toBeNull());
    const lista = JSON.parse(localStorage.getItem('libretype.perfiles')!) as { alias: string }[];
    expect(lista.map((p) => p.alias)).toEqual(['Principal', 'Ana', 'Luis']);
    expect(prefs().perfil).toBe(3);
  });

  it('la primera pantalla de un equipo compartido también deja agrandar la letra', async () => {
    preparar({ perfiles: [PRINCIPAL, ANA] });
    await abrir();
    botonTamano('200%').click();
    await tick();
    expect(prefs().escala).toBe(2);
  });
});

describe('lo que se recuerda de cada persona', () => {
  it('saluda por el alias en Inicio y no en la barra, y deja cambiar de persona', async () => {
    preparar({ perfiles: [PRINCIPAL, ANA], ana: [sesion(LECCIONES[0].id)] });
    await abrir();
    boton('Ana').click();
    await vi.waitFor(() => expect(document.querySelector('.inicio')?.textContent).toContain('Hola, Ana'));
    expect(document.querySelector('.barra')?.textContent).not.toContain('Ana');
    boton('Cambiar de persona').click();
    await tick();
    expect(document.querySelector('.quien')).not.toBeNull();
  });

  it('el texto propio de uno no lo ve el otro, y se va al borrar el perfil', async () => {
    preparar({ perfiles: [PRINCIPAL, ANA], ana: [sesion(LECCIONES[0].id)] });
    await abrir();
    boton('Ana').click();
    await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
    await elegir('propio');
    const editor = () => document.querySelector<HTMLTextAreaElement>('#texto-propio-input')!;
    editor().value = 'carta secreta';
    editor().dispatchEvent(new Event('input', { bubbles: true }));
    await tick();

    await irAInicio();
    boton('Cambiar de persona').click();
    await tick();
    boton('Principal, quien ya practicaba en este equipo').click();
    await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
    await elegir('propio');
    expect(editor().value).toBe('');

    expect(localStorage.getItem('libretype.recuerdos.2')).toContain('carta secreta');
    const panel = await abrirEsteEquipo();
    boton('Borrar el perfil de Ana', panel).click();
    await tick();
    boton('Sí, borrar el perfil de Ana', panel).click();
    await vi.waitFor(() => expect(localStorage.getItem('libretype.recuerdos.2')).toBeNull());
  });
});

describe('con la política del equipo', () => {
  it('con un perfil por defecto entra directo con él, sin preguntar', async () => {
    politica.actual = { actualizaciones: true, perfilPorDefecto: 'ana' };
    preparar({ perfiles: [PRINCIPAL, ANA], ana: [sesion(LECCIONES[0].id), sesion(LECCIONES[1].id, 2)] });
    await abrir();
    expect(document.querySelector('.quien')).toBeNull();
    expect(queToca()).toBe(LECCIONES[2].title);
    expect(prefs().perfil).toBe(2);
  });

  it('si ese perfil no existe, lo crea', async () => {
    politica.actual = { actualizaciones: true, perfilPorDefecto: 'Biblioteca' };
    preparar();
    await abrir();
    expect(document.querySelector('.quien')).toBeNull();
    const lista = JSON.parse(localStorage.getItem('libretype.perfiles')!) as { id: number; alias: string }[];
    expect(lista.map((p) => p.alias)).toEqual(['Principal', 'Biblioteca']);
    expect(prefs().perfil).toBe(2);
    // Perfil recién creado, sin sesiones: colocación de manos.
    expect(document.querySelector('.cero')).not.toBeNull();
  });
});

describe('desde «Este equipo»', () => {
  it('con un solo perfil se puede añadir a otra persona, y entonces Progreso dice de quién es', async () => {
    preparar();
    await abrir();
    const panel = await abrirEsteEquipo();
    expect(panel.querySelector('.panel-cab h2')?.textContent).toBe('Ajustes');
    const alias = panel.querySelector<HTMLInputElement>('#alias-nuevo-perfil')!;
    alias.value = 'Ana';
    alias.dispatchEvent(new Event('input', { bubbles: true }));
    alias.form!.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(panel.querySelector('[data-perfil="2"]')?.textContent).toContain('Ana'));
    // «Principal» no es el nombre de nadie: con otra persona al lado, se pide el suyo.
    await vi.waitFor(() => expect(document.activeElement?.id).toBe('alias-editado'));
    const suyo = panel.querySelector<HTMLInputElement>('#alias-editado')!;
    expect(suyo.value).toBe('');
    suyo.value = 'Carmen';
    suyo.dispatchEvent(new Event('input', { bubbles: true }));
    suyo.form!.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }));
    // Crear no cambia de perfil: sigue practicando quien estaba.
    await vi.waitFor(() => expect(panel.querySelector('[data-perfil="1"]')?.textContent).toMatch(/Carmen\s+· practicando ahora/));
    // Con dos, Progreso dice de quién es.
    boton('Cerrar').click();
    await tick();
    expect((await abrirPanel('Progreso')).querySelector('.panel-cab h2')?.textContent).toBe('Tu progreso · Carmen');
  });

  it('cambiar de perfil trae su progreso y sus lecciones, y deja en lo que le toca', async () => {
    const propia = crearLeccion({ titulo: 'La de Ana', descripcion: '', texto: 'una frase de ana' }, '2026-11-01T10:00:00.000Z', 'propia:ana');
    preparar({
      perfiles: [PRINCIPAL, ANA],
      ana: [sesion(LECCIONES[0].id), sesion(LECCIONES[1].id, 2)],
      prefs: { perfil: 1 },
    });
    localStorage.setItem('libretype.perfil.2.lecciones', JSON.stringify([propia]));
    politica.actual = { actualizaciones: true, perfilPorDefecto: 'Principal' };
    await abrir();
    await elegir('gestionar');
    expect(document.querySelector('[aria-label="Practicar La de Ana"]')).toBeNull();
    boton('Cerrar').click();
    await tick();

    const panel = await abrirEsteEquipo();
    boton('Practicar como Ana', panel).click();
    await vi.waitFor(() => expect(queToca()).toBe(LECCIONES[2].title));
    expect(document.querySelector('#panel-dialogo')).toBeNull();
    expect(prefs().perfil).toBe(2);
    await vi.waitFor(() => expect(document.activeElement?.textContent?.trim()).toBe('Seguir con la lección 3'));

    expect((await abrirPanel('Progreso')).querySelector('.panel-cab h2')?.textContent).toBe('Tu progreso · Ana');
    boton('Cerrar').click();
    await tick();
    const otraVez = await abrirEsteEquipo();
    expect(otraVez.querySelector('[data-perfil="2"]')?.textContent).toContain('practicando ahora');
    boton('Cerrar').click();
    await tick();
    await elegirPropia('La de Ana');
    expect(tituloPractica()).toBe('La de Ana');
  });

  it('un intento a medias no se le apunta al perfil al que se cambia', async () => {
    preparar({ perfiles: [PRINCIPAL, ANA], ana: [sesion(LECCIONES[0].id)], prefs: { perfil: 1 } });
    politica.actual = { actualizaciones: true, perfilPorDefecto: 'Principal' };
    await abrir();
    await seguir();
    await teclear(textoMostrado().slice(0, 5));
    const panel = await abrirEsteEquipo();
    boton('Practicar como Ana', panel).click();
    await vi.waitFor(() => expect(prefs().perfil).toBe(2));
    await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
    await seguir();
    expect(campo().value).toBe('');
    expect(localStorage.getItem('libretype.perfil.2.teclas')).toBeNull();
    expect(JSON.parse(localStorage.getItem('libretype.perfil.2.sesiones')!)).toHaveLength(1);
  });

  it('borrar el perfil que practica pide confirmación y sigue con el principal', async () => {
    preparar({
      perfiles: [PRINCIPAL, ANA], ana: [sesion(LECCIONES[0].id), sesion(LECCIONES[1].id, 2)],
      prefs: { perfil: 2, ultimaLeccion: LECCIONES[2].id },
    });
    politica.actual = { actualizaciones: true, perfilPorDefecto: 'Ana' };
    await abrir();
    expect(queToca()).toBe(LECCIONES[2].title);

    const panel = await abrirEsteEquipo();
    boton('Borrar el perfil de Ana', panel).click();
    await tick();
    expect(localStorage.getItem('libretype.perfil.2.sesiones')).not.toBeNull();
    boton('Sí, borrar el perfil de Ana', panel).click();
    await vi.waitFor(() => expect(localStorage.getItem('libretype.perfil.2.sesiones')).toBeNull());
    await vi.waitFor(() => expect(prefs().perfil).toBe(1));
    // El principal solo tiene superada la primera: está en la segunda.
    await vi.waitFor(() => expect(queToca()).toBe(LECCIONES[1].title));
    expect(JSON.parse(localStorage.getItem('libretype.sesiones')!)).toHaveLength(1);
  });

  it('la copia de seguridad lleva el alias en el nombre cuando hay varios perfiles', async () => {
    preparar({ perfiles: [PRINCIPAL, { ...ANA, alias: 'Ana María Ñ.' }], ana: [sesion(LECCIONES[0].id)], prefs: { perfil: 2 } });
    politica.actual = { actualizaciones: true, perfilPorDefecto: 'Ana María Ñ.' };
    const descargas: string[] = [];
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      descargas.push(this.download);
    });
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() });
    await abrir();
    const panel = await abrirEsteEquipo();
    boton('Exportar copia de seguridad', panel).click();
    await vi.waitFor(() => expect(descargas).toHaveLength(1));
    expect(descargas[0]).toMatch(/^libretype-progreso-ana-maria-n-\d{4}-\d{2}-\d{2}\.json$/);
    clic.mockRestore();
  });
});

describe('informe para el docente', () => {
  it('está en «Este equipo» y habla del perfil que practica', async () => {
    preparar({ perfiles: [PRINCIPAL, ANA], ana: [sesion(LECCIONES[0].id)], prefs: { perfil: 2 } });
    politica.actual = { actualizaciones: true, perfilPorDefecto: 'Ana' };
    await abrir();
    const panel = await abrirEsteEquipo();
    boton('Informe de Ana para imprimir', panel).click();
    await vi.waitFor(() => expect(panel.querySelector('.informe h2')?.textContent).toBe('Informe de práctica de Ana'));
    expect(panel.querySelector('.informe')?.textContent).toMatch(/1 de \d+ lecciones superadas/);
  });
});

describe('una sola cuenta de teclas', () => {
  it('Progreso, Ajustes y el informe dicen la misma, y nadie dice «sin mirar»', async () => {
    const bien = { intentos: 30, aciertos: 30, msTotal: 30 * 250 };
    localStorage.setItem('libretype.teclas', JSON.stringify([
      ['KeyA', bien], ['KeyE', bien], ['Space', bien], ['KeyZ', bien], // la Z, sin abrir aún
      ['KeyS', { intentos: 3, aciertos: 3, msTotal: 900 }],
      ['KeyD', { intentos: 20, aciertos: 10, msTotal: 9000 }],
    ]));
    preparar();
    await abrir();
    const progreso = await abrirPanel('Progreso');
    expect(progreso.querySelector('.resumen')?.textContent).toContain('4 teclas con soltura');
    expect(progreso.querySelector('.mapa li[data-grupo="soltura"]')?.textContent).toContain('con soltura: 4');
    expect(progreso.querySelector('dl.global dd')?.textContent?.trim()).toMatch(/^4\b/);
    expect(progreso.textContent).not.toMatch(/sin\s+mirar/);
    boton('Cerrar').click();
    await tick();
    const ajustes = await abrirEsteEquipo();
    expect(ajustes.querySelector('#seccion-practicar')?.textContent?.replace(/\s+/g, ' ')).toContain('llevas 4.');
    [...ajustes.querySelectorAll('button')].find((b) => b.textContent?.includes('para imprimir'))!.click();
    await tick();
    const hoja = ajustes.querySelector('.hoja')!.textContent!.replace(/\s+/g, ' ');
    expect(hoja).toContain('4 teclas le salen con soltura');
    expect(ajustes.textContent).not.toMatch(/sin\s+mirar/);
  });
});
