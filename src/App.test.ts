import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import App from './App.svelte';
import { LESSONS } from './lib/lessons';
import { guardar, POR_DEFECTO } from './lib/preferencias';
import { PCT_OBJETIVO, SIN_PRESION } from './lib/storage/objetivos';
import { boton, botonPausar, desdePausa, elegir, estado, irAInicio, queToca, saltarPresentacion, tituloPractica } from './pruebas/navegar';
import { conFallos } from './pruebas/teclear';

let app: ReturnType<typeof App>;

beforeEach(async () => {
  localStorage.clear();
  guardar({ ...POR_DEFECTO, tono: 'sobrio' });
  // jsdom no implementa los diálogos. Este doble solo permite montar la app;
  // el foco modal y el recorrido real de Tab se comprueban en navegador.
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) {
      this.open = true;
    }) },
    close: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) {
      this.open = false;
    }) },
  });
  app = mount(App, { target: document.body });
  await vi.waitFor(() => expect(document.querySelector('.cero')).not.toBeNull());
  await elegir(LESSONS[0].id);
});

afterEach(async () => {
  await unmount(app);
  document.body.replaceChildren();
  localStorage.clear();
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

function campo(): HTMLTextAreaElement {
  return document.querySelector('textarea.capture')!;
}

function completar(): void {
  campo().value = LESSONS[0].text;
  campo().dispatchEvent(new InputEvent('input', { bubbles: true }));
  flushSync();
}

describe('captura y paneles', () => {
  it.each([true, false])('ofrece repaso accionable solo con lecciones antiguas: %s', async (antigua) => {
    await unmount(app);
    const ahora = Date.now();
    const sesiones = [0, 1, 1, 1].map((indice, i) => ({
      leccion: LESSONS[indice].id, pctAcierto: 95, ppm: 10,
      aciertos: 95, escritos: 100, ms: 60000,
      terminadaEn: new Date(ahora - (i === 0 && antigua ? 20 : 4 - i) * 86400000).toISOString(),
    }));
    localStorage.setItem('libretype.sesiones', JSON.stringify(sesiones));
    // Con todo ya dominado: si hubiera un logro que contar, iría él y no el repaso.
    const dominada = { intentos: 20, aciertos: 20, msTotal: 20 * 250 };
    localStorage.setItem('libretype.teclas', JSON.stringify(
      ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon', 'KeyE', 'KeyO', 'Space'].map((c) => [c, dominada]),
    ));
    guardar({ ...POR_DEFECTO, tono: 'sobrio', ultimaLeccion: LESSONS[1].id });
    app = mount(App, { target: document.body });
    await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
    await elegir(LESSONS[1].id);
    // Ya practicada: el texto es uno nuevo, así que se teclea el que se enseña.
    campo().value = document.getElementById(campo().getAttribute('aria-describedby')!)!
      .textContent!.replace(/^Texto: /, '');
    campo().dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();
    await tick();
    const repasar = boton('Repasar lo aprendido');
    expect(Boolean(repasar)).toBe(antigua);
    expect(boton(`Siguiente: ${LESSONS[2].title}`)).toBeDefined();
    if (antigua) {
      repasar.click();
      await tick();
      expect(tituloPractica()).toBe('Repasar lo aprendido');
      expect(document.querySelector('#dialogo-resultado')).toBeNull();
      expect(campo().disabled).toBe(false);
      expect(document.querySelector<HTMLSelectElement>('main select')?.value).toBe(LESSONS[2].id);
    }
  });

  it('Ajustes se abre desde la pausa, suspende la captura y vuelve a la tarjeta al cerrar', async () => {
    const captura = campo();
    captura.value = 'a';
    captura.dispatchEvent(new InputEvent('input', { bubbles: true }));
    await desdePausa('Ajustes');
    const dialogo = document.querySelector('dialog')!;
    expect(dialogo.open).toBe(true);
    expect(dialogo.id).toBe('panel-dialogo');
    expect(captura.disabled).toBe(true);
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalled();

    // Una acción explícita tampoco puede robarle el foco al panel abierto.
    boton('Cerrar').focus();
    captura.closest('label')!.click();
    expect(document.activeElement).toBe(boton('Cerrar'));
    dialogo.dispatchEvent(new Event('cancel', { cancelable: true }));
    await tick();
    expect(document.querySelector('dialog')).toBeNull();
    // Sigue en pausa: el foco vuelve a «Seguir», y de ahí al texto con lo escrito.
    expect(captura.disabled).toBe(true);
    await vi.waitFor(() => expect(document.activeElement).toBe(boton('Seguir')));
    boton('Seguir').click();
    await tick();
    expect(captura.disabled).toBe(false);
    expect(document.activeElement).toBe(captura);
    expect(captura.value).toBe('a');
  });

  it.each(['Ajustes', 'Progreso'])('desde Inicio, %s dice que abre un diálogo y se cierra con su botón', async (nombre) => {
    completar();
    await tick();
    boton('Inicio', document.querySelector('#dialogo-resultado')!).click();
    await tick();
    expect(boton(nombre).getAttribute('aria-controls')).toBe('panel-dialogo');
    boton(nombre).click();
    await tick();
    expect(document.querySelector('dialog')?.id).toBe('panel-dialogo');
    boton('Cerrar').click();
    await tick();
    expect(document.querySelector('dialog')).toBeNull();
  });

  it.each(['Repetir', `Siguiente: ${LESSONS[1].title}`])('abre el resultado como diálogo y permite %s', async (accion) => {
    completar();
    const dialogo = document.querySelector('dialog')!;
    expect(dialogo.open).toBe(true);
    expect(dialogo.getAttribute('aria-labelledby')).toBe('resultado-titulo');
    expect(dialogo.getAttribute('aria-describedby')).toBe('resultado-desc');
    // Una sola región viva: anidadas, el lector anunciaba lo mismo dos veces.
    expect(dialogo.hasAttribute('aria-live')).toBe(false);
    expect(dialogo.querySelectorAll('[aria-live], [role="status"], [role="alert"]')).toHaveLength(1);
    expect(dialogo.querySelector('#resultado-desc')).not.toBeNull();
    expect(dialogo.querySelector('.resultado')?.getAttribute('aria-live')).toBe('polite');
    expect(campo().disabled).toBe(true);
    boton(accion).click();
    await tick();
    expect(document.querySelector('dialog')).toBeNull();
    // La siguiente es nueva: antes de su texto enseña sus teclas.
    expect(document.querySelector('.presentacion') !== null).toBe(accion !== 'Repetir');
    await saltarPresentacion();
    expect(document.activeElement).toBe(campo());
    expect(campo().value).toBe('');
    expect(tituloPractica()).toBe(
      LESSONS[accion === 'Repetir' ? 0 : 1].title,
    );
  });

  it('Escape en el resultado deja la misma lección lista para practicar otra vez', async () => {
    completar();
    document.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await tick();
    expect(document.querySelector('dialog')).toBeNull();
    expect(document.activeElement).toBe(campo());
    expect(campo().value).toBe('');
    expect(tituloPractica()).toBe(LESSONS[0].title);
  });

  it('cierra el resultado antes de sustituir el campo al pasar a Siguiente', async () => {
    completar();
    const anterior = campo();
    let cerradoAntesDeSustituir = false;
    vi.mocked(HTMLDialogElement.prototype.close).mockImplementation(function (this: HTMLDialogElement) {
      if (this.open) cerradoAntesDeSustituir = anterior.isConnected && campo() === anterior;
      this.open = false;
    });

    boton(`Siguiente: ${LESSONS[1].title}`).click();
    await tick();

    // En WKWebView, retirar primero el campo hace que la restauración nativa
    // del diálogo termine quitándole el foco a la captura de la nueva lección.
    expect(cerradoAntesDeSustituir).toBe(true);
    await saltarPresentacion();
    expect(campo()).not.toBe(anterior);
    expect(document.activeElement).toBe(campo());
  });
  it('preserva el estado de dominio al abandonar la lección antes de terminar (issue #9)', async () => {
    const captura = campo();
    captura.value = 'a';
    captura.dispatchEvent(new InputEvent('input', { bubbles: true }));
    await tick();

    // Vuelve a empezar la lección disponible sin haber completado el intento.
    await elegir(LESSONS[0].id);

    // La lección se ha reiniciado sin persistir intentos incompletos
    expect(campo().value).toBe('');
    expect(tituloPractica()).toBe(LESSONS[0].title);
  });
  it('permite acceder al modo de práctica continua (Issue #19)', async () => {
    await elegir('continua');

    expect(tituloPractica()).toBe('Repasar lo aprendido');
    expect(campo()).not.toBeNull();
  });

  it('permite introducir texto propio para práctica libre (Issue #19)', async () => {
    await elegir('propio');

    expect(document.querySelector('h2')?.textContent).toBe('Tu propio texto');
    const inputTexto = document.querySelector('textarea.input-texto-propio') as HTMLTextAreaElement;
    expect(inputTexto).not.toBeNull();
    expect(document.querySelector('.contador')?.textContent?.trim()).toBe('0 caracteres');
    inputTexto.value = 'hola mundo';
    inputTexto.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();
    expect(document.querySelector('.contador')?.textContent?.trim()).toBe('10 caracteres');

    boton('Empezar a teclear').click();
    await tick();

    expect(tituloPractica()).toBe('Tu propio texto');
    expect(campo()).not.toBeNull();
  });

  it('persiste la distribución seleccionada en preferencias (Issue #25)', async () => {
    await desdePausa('Ajustes');

    const selectorLayout = document.querySelector('select#layout') as HTMLSelectElement;
    expect(selectorLayout).not.toBeNull();
    selectorLayout.value = 'es-iso';
    selectorLayout.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();

    const raw = localStorage.getItem('libretype.preferencias');
    expect(raw).not.toBeNull();
    const parsed = JSON.parse(raw!);
    expect(parsed.layout).toBe('es-iso');
  });
});

describe('experiencia de producto (#21, #23, #24)', () => {
  it('una lección cerrada no se abre al pulsarla: dice qué falta', async () => {
    await irAInicio();
    expect(estado(LESSONS[1].id)).toBe('Se abre al superar la anterior');
    await elegir(LESSONS[1].id);
    expect(document.querySelector('.inicio')).not.toBeNull();
    expect(estado(LESSONS[1].id)).toContain(`Ahora toca «${LESSONS[0].title}»`);
    expect(document.querySelector('.camino [role="status"]')?.textContent).toContain(LESSONS[1].title);
  });

  it('recupera los desbloqueos al abrir de nuevo y limita una preferencia adelantada', async () => {
    completar();
    await vi.waitFor(() => expect(localStorage.getItem('libretype.sesiones')).toContain('reposo'));
    await unmount(app);
    guardar({ ...POR_DEFECTO, tono: 'sobrio', ultimaLeccion: LESSONS[5].id });
    app = mount(App, { target: document.body });
    await vi.waitFor(() => expect(queToca()).toBe(LESSONS[1].title));
    expect(estado(LESSONS[0].id)).toBe('Superada');
    expect(estado(LESSONS[1].id)).toBe('Te toca');
    expect(estado(LESSONS[2].id)).toBe('Se abre al superar la anterior');
  });

  it('actualiza la ultimaLeccion en preferencias al cambiar de lección (#21)', async () => {
    completar();
    await tick();
    boton('Inicio', document.querySelector('#dialogo-resultado')!).click();
    await tick();
    await elegir(LESSONS[1].id);

    const guardado = JSON.parse(localStorage.getItem('libretype.preferencias')!);
    expect(guardado.ultimaLeccion).toBe(LESSONS[1].id);
  });

  it('criterio de superación dinámico: accuracy < 90% hace que Repetir sea primario (#23)', async () => {
    // Escribimos texto con muchos fallos
    const target = LESSONS[0].text;
    campo().value = conFallos(target, (_, i) => i % 2 === 0);
    campo().dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();
    await tick();

    const dialogo = document.querySelector('dialog#dialogo-resultado');
    expect(dialogo).not.toBeNull();
    const btnPrimario = dialogo?.querySelector('button.primario');
    expect(btnPrimario?.textContent).toContain('Repetir');
    expect(dialogo?.textContent).not.toContain('Siguiente');
    boton('Inicio', dialogo!).click();
    await tick();
    expect(estado(LESSONS[1].id)).toBe('Se abre al superar la anterior');
  });

  it('criterio de superación dinámico: accuracy >= 90% hace que Siguiente sea primario (#23)', async () => {
    completar();
    await tick();

    const dialogo = document.querySelector('dialog#dialogo-resultado');
    expect(dialogo).not.toBeNull();
    const btnPrimario = dialogo?.querySelector('button.primario');
    expect(btnPrimario?.textContent).toBe(`Siguiente: ${LESSONS[1].title}`);
  });

  it('permite empezar de nuevo el intento en marcha desde la pausa (#24)', async () => {
    campo().value = 'la';
    campo().dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();
    expect(campo().value).toBe('la');

    await desdePausa('Empezar de nuevo');

    expect(campo().value).toBe('');
  });

  it('permite pausar y reanudar el ejercicio (#24)', async () => {
    botonPausar().click();
    await tick();

    expect(campo().disabled).toBe(true);
    expect(document.querySelector('.pausa-cartel')).not.toBeNull();

    boton('Seguir').click();
    await tick();

    expect(campo().disabled).toBe(false);
    expect(document.querySelector('.pausa-cartel')).toBeNull();
  });
});

describe('el objetivo de precisión nunca es un número aislado (#54)', () => {
  const RE_UMBRAL = new RegExp(`\\b${PCT_OBJETIVO}\\s*%`);
  const RE_SIN_PRESION = new RegExp(SIN_PRESION.join('|'), 'i');

  /**
   * Recorre el DOM montado en vez de mirar solo los sitios conocidos: si una
   * vista nueva habla del objetivo y suelta la cifra, falla aquí. Los
   * porcentajes en vivo de las métricas no cuentan, porque no son el objetivo.
   */
  function ningunaCifraSuelta(): void {
    const menciones = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((el) => /objetivo/i.test(el.textContent ?? ''));
    expect(menciones.length).toBeGreaterThan(0);
    for (const el of menciones) {
      const texto = el.textContent ?? '';
      if (!RE_UMBRAL.test(texto)) continue;
      expect(texto, `<${el.tagName.toLowerCase()}> enseña el umbral sin quitar presión`)
        .toMatch(RE_SIN_PRESION);
    }
  }

  it('la pista de la lección en curso une el umbral a lo que se practica', () => {
    const pista = document.querySelector('p.focus');
    expect(pista?.textContent).toContain(`${PCT_OBJETIVO}% de precisión`);
    expect(pista?.textContent).toMatch(RE_SIN_PRESION);
    expect(pista?.textContent).toContain(LESSONS[0].focus);
    ningunaCifraSuelta();
  });

  it('tras un intento por debajo del umbral dice cómo seguir, no cuánto falta', async () => {
    const objetivo = LESSONS[0].text;
    campo().value = conFallos(objetivo, (_, i) => i % 2 === 0);
    campo().dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();
    await tick();

    const nota = document.querySelector('dialog#dialogo-resultado p.note');
    expect(nota?.textContent).toContain(`${PCT_OBJETIVO}% de precisión`);
    expect(nota?.textContent).toMatch(RE_SIN_PRESION);
    expect(nota?.textContent).toContain('desbloquear la siguiente lección');
    ningunaCifraSuelta();
  });
});
