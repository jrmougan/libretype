/**
 * Moverse por la aplicación montada en los tests, pulsando lo mismo que pulsa quien
 * la usa. Si una pantalla deja de tener salida o una forma de practicar deja de
 * alcanzarse desde Inicio, falla aquí y no solo en el test que la mira.
 */
import { flushSync, tick } from 'svelte';

const limpio = (e: Element | null | undefined): string => e?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

export const boton = (texto: string, raiz: ParentNode = document): HTMLButtonElement =>
  [...raiz.querySelectorAll('button')].find((b) => limpio(b) === texto)!;

/** El nombre del botón de pausar lleva la tecla al lado, que no se anuncia. */
export const botonPausar = (): HTMLButtonElement => document.querySelector('.barra .pausar')!;

const enInicio = (): boolean => document.querySelector('.inicio') !== null;

/** Lo que se practica, sin el número de la lección. Vacío si no se practica nada. */
export const tituloPractica = (): string => limpio(document.querySelector('.barra h1.titulo')).replace(/^\d+ · /, '');

/** El título de la tarjeta principal de Inicio: lo que toca. */
export const queToca = (): string => limpio(document.querySelector('#toca-tit'));

export const tarjeta = (id: string): HTMLButtonElement => document.querySelector(`[data-leccion="${id}"]`)!;

/** El estado de una lección, tal como se lee en su tarjeta del camino. */
export const estado = (id: string): string => limpio(tarjeta(id)?.querySelector('.estado'));

async function pulsar(b: HTMLButtonElement | null | undefined, que: string): Promise<void> {
  if (!b) throw new Error(`No se encuentra «${que}»`);
  b.click();
  await tick();
  flushSync();
  await tick();
}

/** Vuelve a Inicio desde donde sea, contestando que sí si pregunta. */
export async function irAInicio(): Promise<void> {
  if (enInicio()) return;
  await pulsar(document.querySelector<HTMLButtonElement>('.barra .ir-inicio'), 'Inicio');
  if (!enInicio()) await pulsar(boton('Salir al inicio'), 'Salir al inicio');
}

/**
 * La primera vez, una lección enseña antes sus teclas. Los tests que miran la práctica
 * se la saltan por el botón que tiene cualquiera; el recorrido entero lo prueba
 * `App.presentacion.test.ts`.
 */
export async function saltarPresentacion(): Promise<void> {
  if (document.querySelector('.presentacion')) await pulsar(boton('Ir directamente al texto'), 'Ir directamente al texto');
}

const ENLACES: Record<string, RegExp> = { cero: /^Antes de empezar/, colocacion: /^¿Ya escribes algo\?/ };

/**
 * Abre desde Inicio una lección (por su identificador), un modo
 * ('continua', 'fluidez', 'propio', 'gestionar'), 'cero' o 'colocacion'.
 */
export async function elegir(valor: string): Promise<void> {
  await irAInicio();
  if (ENLACES[valor]) {
    return pulsar([...document.querySelectorAll('button')].find((b) => ENLACES[valor].test(limpio(b))), valor);
  }
  await pulsar(tarjeta(valor) ?? document.querySelector<HTMLButtonElement>(`[data-modo="${valor}"]`), valor);
  await saltarPresentacion();
}

/** Una lección propia, por su título: se llega desde el panel «Tus lecciones». */
export async function elegirPropia(titulo: string): Promise<void> {
  await elegir('gestionar');
  await pulsar(document.querySelector<HTMLButtonElement>(`button[aria-label="Practicar ${titulo}"]`), titulo);
}

/** El botón principal de Inicio. */
export async function seguir(): Promise<void> {
  await pulsar(document.querySelector<HTMLButtonElement>('.principal .primario'), 'lo que toca');
  await saltarPresentacion();
}

/** Pausa y pulsa un botón de la tarjeta. */
export async function desdePausa(texto: string): Promise<void> {
  await pulsar(botonPausar(), 'Pausar');
  await pulsar(boton(texto, document.querySelector('.pausa-cartel')!), texto);
}

/** Los botones de tamaño, por su valor: «200%». Delante llevan una muestra decorativa. */
export const botonTamano = (valor: string): HTMLButtonElement =>
  [...document.querySelectorAll('button')].find((b) => limpio(b).endsWith(`Texto al ${valor}`))!;

export async function abrirPanel(cual: 'Progreso' | 'Ajustes'): Promise<HTMLElement> {
  await irAInicio();
  await pulsar(boton(cual), cual);
  return document.querySelector<HTMLElement>('#panel-dialogo')!;
}

/** Personas, copias, borrado e informe: Ajustes, en la pestaña «Este equipo». */
export async function abrirEsteEquipo(): Promise<HTMLElement> {
  const panel = await abrirPanel('Ajustes');
  await pulsar(boton('Este equipo', panel), 'Este equipo');
  return panel;
}
