/**
 * La primera vez que se abre una lección: se presentan sus teclas, se prueban y luego
 * se escribe. Con la aplicación montada, porque lo que importa es que nada de lo de
 * antes del texto cuente, y que desde cada paso se pueda salir.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import App from './App.svelte';
import { catalogo } from './lib/lecciones/catalogo';
import { guardar, POR_DEFECTO } from './lib/preferencias';
import { boton, botonPausar, irAInicio, tarjeta, tituloPractica } from './pruebas/navegar';
import { conFallos } from './pruebas/teclear';

const L = catalogo.principal.lecciones;
const sesion = (leccion: string) => ({
  leccion, pctAcierto: 95, ppm: 20, aciertos: 95, escritos: 100, ms: 60000, terminadaEn: '2026-11-01T10:00:00.000Z',
});
const hasta = (id: string) => L.slice(0, catalogo.indiceEnCurso(id)).map((l) => sesion(l.id));

let app: ReturnType<typeof App> | null = null;

const campo = (): HTMLTextAreaElement => document.querySelector('textarea.capture')!;
const textoMostrado = (): string =>
  document.getElementById(campo().getAttribute('aria-describedby')!)!.textContent!.replace(/^Texto: /, '');
const presentacion = (): HTMLElement | null => document.querySelector('.presentacion');
const foco = (): string | undefined => document.activeElement?.textContent?.trim();
const guardadas = (): { leccion: string }[] => JSON.parse(localStorage.getItem('libretype.sesiones') ?? '[]');
const teclas = (): string | null => localStorage.getItem('libretype.teclas');

const esperar = async (): Promise<void> => { await tick(); flushSync(); await tick(); await tick(); };

async function abrirLeccion(id: string, sesiones: unknown[] = hasta(id)): Promise<void> {
  localStorage.setItem('libretype.sesiones', JSON.stringify(sesiones));
  localStorage.setItem('libretype.recuerdos.1', JSON.stringify({ cero: 'hecha' }));
  guardar({ ...POR_DEFECTO, tono: 'sobrio' });
  app = mount(App, { target: document.body });
  await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
  tarjeta(id).click();
  await esperar();
}

async function pulsar(texto: string): Promise<void> {
  boton(texto).click();
  await esperar();
}

async function teclear(texto: string): Promise<void> {
  campo().value = texto;
  campo().dispatchEvent(new InputEvent('input', { bubbles: true }));
  await esperar();
}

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

describe('la primera vez se presentan las teclas', () => {
  it.each(L.map((l) => l.id))('%s: antes del texto, sus teclas; con sesiones, no', async (id) => {
    await abrirLeccion(id);
    expect(presentacion()?.querySelector('h2')?.textContent).toMatch(/^Teclas? nuevas?: /);
    expect(presentacion()!.querySelectorAll('li').length).toBeGreaterThan(0);
    expect(campo()).toBeNull();
    expect(foco()).toBe('Probar las teclas');

    await unmount(app!);
    document.body.replaceChildren();
    await abrirLeccion(id, [...hasta(id), sesion(id)]);
    expect(presentacion()).toBeNull();
    expect(document.activeElement).toBe(campo());
  });

  it('dice el dedo y el gesto, y el umbral no aparece', async () => {
    await abrirLeccion('vocales-1');
    expect(presentacion()!.textContent).toContain('La E, con el corazón izquierdo: sube desde la D y vuelve a la D');
    expect(presentacion()!.textContent).not.toMatch(/\d+ ?%|Objetivo/);
    const siguientes = [...presentacion()!.querySelectorAll('.key.next')].map((k) => k.getAttribute('data-code'));
    expect(siguientes.sort()).toEqual(['KeyE', 'KeyO']);
  });
});

describe('el calentamiento no cuenta', () => {
  it('recorrido entero: teclas, calentamiento, «Ya las conoces» y el texto, que sí cuenta', async () => {
    await abrirLeccion('vocales-1');
    const antes = teclas();
    await pulsar('Probar las teclas');
    expect(document.activeElement).toBe(campo());
    expect(tituloPractica()).toBe(L[1].title);
    expect(document.querySelector('.metricas')).toBeNull();
    expect(boton('Ir al texto')).toBeDefined();
    expect(textoMostrado()).toContain('ded');

    // Con fallos a propósito: tampoco esos cuentan.
    await teclear(conFallos(textoMostrado()));
    expect(document.querySelector('#dialogo-resultado')).toBeNull();
    expect(presentacion()?.querySelector('h2')?.textContent).toBe('Ya las conoces');
    expect(foco()).toBe('Empezar la lección');
    expect(guardadas()).toHaveLength(1);
    expect(teclas()).toBe(antes);

    await pulsar('Empezar la lección');
    expect(textoMostrado()).toBe(L[1].text);
    expect(document.activeElement).toBe(campo());
    await teclear(L[1].text);
    await vi.waitFor(() => expect(guardadas()).toHaveLength(2));
    expect(guardadas()[1].leccion).toBe('vocales-1');
    const dialogo = document.querySelector('#dialogo-resultado')!;
    // Los fallos del calentamiento no aparecen como lo que ha costado.
    expect(dialogo.textContent).not.toMatch(/costar|costado/i);
    // Ocho intentos como mínimo: los del calentamiento no han sumado ninguno.
    const e = JSON.parse(teclas()!) as unknown;
    expect(JSON.stringify(e)).toContain('KeyE');
    const esperadas = [...L[1].text].filter((c) => c === 'e').length;
    expect(JSON.stringify(e)).toMatch(new RegExp(`KeyE[^}]*"intentos":${esperadas}\\b`));
  });

  it('se puede dejar en cualquier momento y se pausa como lo demás', async () => {
    await abrirLeccion('nasales');
    await pulsar('Probar las teclas');
    campo().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await esperar();
    expect(document.querySelector('.pausa-cartel')).not.toBeNull();
    await pulsar('Seguir');
    await teclear(textoMostrado().slice(0, 4));
    await pulsar('Ir al texto');
    expect(textoMostrado()).toBe(L[2].text);
    expect(campo().value).toBe('');
    expect(document.activeElement).toBe(campo());
    expect(guardadas()).toHaveLength(2);
  });

  it('desde la presentación se va directamente al texto, o a Inicio', async () => {
    await abrirLeccion('reposo');
    await pulsar('Ir directamente al texto');
    expect(textoMostrado()).toBe(L[0].text);
    await irAInicio();
    tarjeta('reposo').click();
    await esperar();
    expect(presentacion()).not.toBeNull();
    await irAInicio();
    expect(document.querySelector('.inicio')).not.toBeNull();
  });

  it('mantener pulsado el Intro con el que se llegó no se salta la pantalla', async () => {
    await abrirLeccion('reposo');
    const repetido = new KeyboardEvent('keydown', { key: 'Enter', repeat: true, bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(repetido);
    expect(repetido.defaultPrevented).toBe(true);
    const primero = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(primero);
    expect(primero.defaultPrevented).toBe(false);
  });
});

describe('«Ver las teclas»', () => {
  it('sin nada escrito, vuelve a la presentación entera', async () => {
    await abrirLeccion('vocales-1', [...hasta('vocales-1'), sesion('vocales-1')]);
    expect(boton('¿Qué se practica?')).toBeUndefined();
    await pulsar('Ver las teclas');
    expect(foco()).toBe('Probar las teclas');
    expect(campo()).toBeNull();
  });

  it('con el texto a medias no se pierde nada, y al salir a Inicio se pregunta', async () => {
    await abrirLeccion('vocales-1', [...hasta('vocales-1'), sesion('vocales-1')]);
    const escrito = textoMostrado().slice(0, 30);
    await teclear(escrito);
    await pulsar('Ver las teclas');
    expect(foco()).toBe('Volver al texto');
    expect(boton('Probar las teclas')).toBeUndefined();
    expect(campo().disabled).toBe(true);
    await pulsar('Volver al texto');
    expect(campo().value).toBe(escrito);
    expect(document.activeElement).toBe(campo());

    await pulsar('Ver las teclas');
    document.querySelector<HTMLButtonElement>('.barra .ir-inicio')!.click();
    await esperar();
    expect(document.querySelector('.pausa-cartel h2')?.textContent).toContain('¿Lo dejamos aquí?');
    await pulsar('Seguir practicando');
    expect(campo().value).toBe(escrito);
  });

  it('en pausa también se puede abrir, y al volver ya no está en pausa', async () => {
    await abrirLeccion('vocales-1', [...hasta('vocales-1'), sesion('vocales-1')]);
    await teclear(textoMostrado().slice(0, 5));
    botonPausar().click();
    await esperar();
    await pulsar('Ver las teclas');
    await pulsar('Volver al texto');
    expect(document.querySelector('.pausa-cartel')).toBeNull();
    expect(document.activeElement).toBe(campo());
  });

  it('un modo sin teclas nuevas conserva su explicación', async () => {
    await abrirLeccion('vocales-1', [sesion('reposo')]);
    await irAInicio();
    document.querySelector<HTMLButtonElement>('[data-modo="fluidez"]')!.click();
    await esperar();
    expect(boton('Ver las teclas')).toBeUndefined();
    expect(boton('Ocultar') ?? boton('¿Qué se practica?')).toBeDefined();
  });
});
