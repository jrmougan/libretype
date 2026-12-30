/**
 * Regresiones de interfaz encontradas mirando la aplicación de verdad en un
 * navegador. Lo que depende del pintado no se puede comprobar en jsdom y se
 * remedió con capturas: aquí queda lo que sí se puede fijar, que es la estructura
 * y las reglas de CSS de las que depende.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import App from './App.svelte';
import ResultadoLeccion from './lib/components/ResultadoLeccion.svelte';
import type { Stats } from './lib/keyboard/engine';
import { VOCES } from './lib/voz';
import appSvelte from './App.svelte?raw';
import panelSvelte from './lib/components/PanelSuperpuesto.svelte?raw';
import leccionCeroSvelte from './lib/components/LeccionCero.svelte?raw';
import progresoSvelte from './lib/components/Progreso.svelte?raw';
import { catalogo } from './lib/lecciones/catalogo';
import { crearLeccion } from './lib/lecciones/personalizadas';
import { guardar, POR_DEFECTO, type Preferencias } from './lib/preferencias';
import { abrirEsteEquipo, boton, botonPausar, elegir, elegirPropia } from './pruebas/navegar';
import { conFallos } from './pruebas/teclear';

const AHORA = '2026-11-04T10:00:00.000Z';
const TEXTO = 'una frase para practicar';
const SESION = {
  leccion: catalogo.primera.id, pctAcierto: 50, ppm: 10, aciertos: 50, escritos: 100, ms: 60000,
  terminadaEn: '2026-11-01T10:00:00.000Z',
};

let app: ReturnType<typeof App> | null = null;

async function abrir(prefs: Partial<Preferencias> = {}, sesiones: unknown[] = [SESION]): Promise<void> {
  localStorage.setItem('libretype.lecciones', JSON.stringify([
    crearLeccion({ titulo: 'Mía', descripcion: '', texto: TEXTO }, AHORA, 'propia:mia'),
  ]));
  localStorage.setItem('libretype.sesiones', JSON.stringify(sesiones));
  guardar({ ...POR_DEFECTO, tono: 'sobrio', ...prefs });
  app = mount(App, { target: document.body });
  await vi.waitFor(() => expect(document.querySelector('.escena .note[role="status"]')).toBeNull());
  await tick();
}

/** Abierta y ya practicando: la lección propia «Mía» o la que se diga. */
async function practicar(prefs: Partial<Preferencias> = {}, leccion: string = catalogo.primera.id, sesiones?: unknown[]): Promise<void> {
  await abrir(prefs, sesiones);
  await (leccion === 'propia:mia' ? elegirPropia('Mía') : elegir(leccion));
}

const campo = (): HTMLTextAreaElement => document.querySelector('textarea.capture')!;

async function teclear(texto: string): Promise<void> {
  campo().value = texto;
  campo().dispatchEvent(new InputEvent('input', { bubbles: true }));
  flushSync();
  await tick();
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

describe('lo que dejaba la pantalla rota', () => {
  it('la aplicación no se puede desplazar por programa', () => {
    // Con `hidden`, enfocar un campo de captura fuera de vista movía `.app` entera:
    // la barra se iba, y en la lección cero al 200% quedaba una pantalla en blanco.
    expect(appSvelte).toMatch(/\.app\s*\{[^}]*overflow:\s*clip;/);
    // Y la zona de prueba es la referencia de su campo, que se desplaza con ella.
    expect(leccionCeroSvelte).toMatch(/\.prueba\s*\{[^}]*position:\s*relative;/);
  });

  it('la zona de prueba no se encoge por debajo de su texto', () => {
    expect(leccionCeroSvelte).toMatch(/\.texto\s*\{[^}]*grid-auto-rows:\s*max-content;/);
  });

  it('la pausa va sobre el texto y deja la barra operable', async () => {
    await practicar();
    botonPausar().click();
    await tick();
    const cartel = document.querySelector('.pausa-cartel')!;
    // Un botón dentro de un <label> es inválido, y esta caja sin referencia cubría
    // toda la aplicación.
    expect(cartel.closest('label')).toBeNull();
    expect(cartel.closest('.drill')).not.toBeNull();
    boton('Seguir').click();
    await tick();
    expect(document.querySelector('.pausa-cartel')).toBeNull();
    expect(campo().disabled).toBe(false);
  });

  it('mientras se elige el tono no hay Inicio al que ir, y al elegirlo se llega a él', async () => {
    await abrir({ tono: null });
    expect(boton('Inicio')).toBeUndefined();
    expect(boton('Progreso')).toBeUndefined();
    (document.querySelector('button.opcion') as HTMLButtonElement).click();
    await tick();
    expect(document.querySelector('.inicio')).not.toBeNull();
  });

  it('el ancho de los paneles crece con la letra', () => {
    // La caja centrada es quien mide ahora; el <dialog> ocupa la ventana y pinta el velo.
    const anchos = [...panelSvelte.matchAll(/\.panel-caja[.\w-]*\s*\{[^}]*?width:\s*([^;]+);/g)].map((m) => m[1]);
    expect(anchos).toHaveLength(3);
    for (const ancho of anchos) {
      expect(ancho).toMatch(/^min\(calc\(\d+rem \* var\(--ui-scale\)\), 100%\)$/);
    }
  });
});

describe('AvPág en un panel', () => {
  it('desplaza lo de dentro aunque el foco esté en el título', async () => {
    await abrir();
    boton('Progreso').click();
    await tick();
    const cuerpo = document.querySelector<HTMLElement>('.panel-cuerpo')!;
    Object.defineProperty(cuerpo, 'clientHeight', { configurable: true, value: 500 });
    const e = new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true, cancelable: true });
    document.querySelector('.panel-cab h2')!.dispatchEvent(e);
    expect(cuerpo.scrollTop).toBe(450);
    expect(e.defaultPrevented).toBe(true);
    // Y es la referencia de los `.sr-only`: colgando del diálogo, lo desplazaban a él.
    expect(panelSvelte).toMatch(/\.panel-cuerpo\s*\{[^}]*position:\s*relative;/);
  });
});

describe('controles de la lección', () => {
  it('empezar de nuevo existe una sola vez, en la pausa, y no en la barra', async () => {
    await practicar();
    const reiniciar = () => [...document.querySelectorAll('button')]
      .filter((b) => /reiniciar|empezar de nuevo/i.test(`${b.textContent} ${b.getAttribute('aria-label') ?? ''}`));
    expect(reiniciar()).toHaveLength(0);
    botonPausar().click();
    await tick();
    expect(reiniciar()).toHaveLength(1);
    expect(reiniciar()[0].closest('.pausa-cartel')).not.toBeNull();
  });

  it('la letra grande activa el modo compacto de barra y lección', async () => {
    await practicar({ escala: 2 });
    expect(document.querySelector('.app.compacta')).not.toBeNull();
    expect(document.querySelector('.drill.compacta')).not.toBeNull();
    // El título es uno solo y es el encabezado de la página.
    expect(document.querySelector('h1')?.textContent).toBe(`1 · ${catalogo.primera.title}`);
    expect(document.querySelector('.drill h2')).toBeNull();
  });

  it('al 100% no se aprieta nada', async () => {
    await abrir();
    expect(document.querySelector('.app.compacta')).toBeNull();
  });

  it('el texto de un solo uso enfoca el campo al abrirse', async () => {
    await abrir();
    await elegir('propio');
    expect(document.activeElement).toBe(document.querySelector('#texto-propio-input'));
  });

  it('un texto de un solo uso vacío lo dice en vez de no hacer nada', async () => {
    await abrir();
    await elegir('propio');
    boton('Empezar a teclear').click();
    await tick();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Todavía no hay nada');
  });
});

describe('después de terminar', () => {
  const botones = () => [...document.querySelectorAll('#dialogo-resultado button')].map((b) => b.textContent?.trim());

  it('en una lección propia ofrece volver a tus lecciones, con la práctica lista', async () => {
    await practicar({}, 'propia:mia');
    await teclear(TEXTO);
    expect(botones()).toEqual(['Tus lecciones', 'Repetir', 'Inicio']);
    expect(document.activeElement?.textContent?.trim()).toBe('Tus lecciones');

    boton('Tus lecciones').click();
    await tick();
    expect(document.querySelector('#dialogo-resultado')).toBeNull();
    expect(document.querySelector('#panel-dialogo')?.getAttribute('aria-label')).toBe('Tus lecciones');
    // Al cerrar no puede quedar una lección ya terminada y sin nada que hacer.
    boton('Cerrar').click();
    await tick();
    expect(campo().value).toBe('');
  });

  it('con el temario terminado ofrece ver el progreso: nunca un callejón', async () => {
    const ultima = catalogo.lecciones[catalogo.lecciones.length - 1];
    const sesiones = catalogo.lecciones.map((l) => ({ ...SESION, leccion: l.id, pctAcierto: 95 }));
    await practicar({}, ultima.id, sesiones);
    // Ya practicada: el texto puede ser uno nuevo, así que se teclea el que se enseña.
    await teclear(document.getElementById(campo().getAttribute('aria-describedby')!)!.textContent!.replace(/^Texto: /, ''));
    expect(botones()).toEqual(['Ver tu progreso', 'Repetir', 'Inicio']);
  });

  it('por debajo del objetivo lo primero es repetir, sin regañar', async () => {
    await practicar({}, 'propia:mia');
    await teclear(conFallos(TEXTO));
    // Con todo fallado se ofrece además practicar las teclas que costaron, detrás.
    expect(botones()).toEqual(['Repetir', 'Tus lecciones', 'Inicio', 'Practicar estas teclas']);
    expect(document.querySelector('#dialogo-resultado .primario')?.textContent?.trim()).toBe('Repetir');
  });
});

describe('el diálogo de resultado (dirección visual 1a)', () => {
  it('el tono tranquilo no lleva franja, y el récord va en su chip con la palabra', async () => {
    const dialogo = mount(ResultadoLeccion, {
      target: document.body,
      props: {
        stats: { wpm: 20, accuracy: 100, correct: 10, typed: 10, elapsedMs: 6000 } satisfies Stats,
        record: true, celebra: false, voz: VOCES.sobrio, avance: null, onRepetir: () => {},
      },
    });
    flushSync();
    expect(document.querySelector('#dialogo-resultado .franja')).toBeNull();
    const chip = document.querySelector('#dialogo-resultado .chip-record');
    expect(chip?.textContent).toContain('★');
    expect(chip?.textContent).toContain('Récord');
    expect(document.getElementById('resultado-titulo')?.textContent).toBe(VOCES.sobrio.record);
    await unmount(dialogo);
  });

  it('con el tono de celebración lleva la franja de los dedos, que es decorativa', async () => {
    await practicar({ tono: 'juego' }, 'propia:mia');
    await teclear(TEXTO);
    expect(document.querySelector('#dialogo-resultado .franja')?.getAttribute('aria-hidden')).toBe('true');
  });

  it('la tarjeta de precisión solo se pinta de acierto cuando lo es', async () => {
    await practicar({}, 'propia:mia');
    await teclear(TEXTO);
    expect(document.querySelectorAll('#resultado-desc .cifra')).toHaveLength(2);
    expect(document.querySelector('#resultado-desc .cifra-ok')?.textContent).toContain('100%');
    // Leído de corrido sigue siendo una frase, no dos cifras sueltas.
    expect(document.querySelector('#resultado-desc')?.textContent?.replace(/\s+/g, ' '))
      .toMatch(/\d+ palabras por minuto, 100% de precisión\./);
    boton('Repetir').click();
    await tick();
    await teclear(conFallos(TEXTO));
    expect(document.querySelector('#resultado-desc .cifra-ok')).toBeNull();
    expect(document.querySelector('#resultado-desc')?.textContent).toContain('de precisión');
    // Sin récord no hay chip.
    expect(document.querySelector('#dialogo-resultado .chip-record')).toBeNull();
  });
});

describe('el panel no tira lo escrito', () => {
  const abrirFormulario = async (): Promise<void> => {
    await abrir();
    await elegir('gestionar');
    boton('Nueva lección').click();
    await tick();
  };
  const cancelar = async (): Promise<void> => {
    document.querySelector('#panel-dialogo')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    await tick();
  };

  it('sin cambios, Escape cierra sin preguntar', async () => {
    await abrirFormulario();
    await cancelar();
    expect(document.querySelector('#panel-dialogo')).toBeNull();
  });

  it('con cambios, Escape pregunta y deja seguir o descartar', async () => {
    await abrirFormulario();
    const texto = document.querySelector<HTMLTextAreaElement>('#propia-texto')!;
    texto.value = 'un texto largo que no quiero perder';
    texto.dispatchEvent(new Event('input', { bubbles: true }));
    await tick();

    await cancelar();
    expect(document.querySelector('#panel-dialogo')).not.toBeNull();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('cambios sin guardar');
    expect(document.activeElement).toBe(boton('Seguir escribiendo'));

    boton('Seguir escribiendo').click();
    await tick();
    expect(document.querySelector('[role="alert"]')).toBeNull();
    expect(texto.value).toContain('no quiero perder');

    boton('Cerrar').click();
    await tick();
    boton('Cerrar sin guardar').click();
    await tick();
    expect(document.querySelector('#panel-dialogo')).toBeNull();
  });
});

describe('progreso', () => {
  it('no repite título ni pega la etiqueta al nombre de la lección', async () => {
    await abrir();
    boton('Progreso').click();
    await tick();
    const titulos = [...document.querySelectorAll('#panel-dialogo h2')].map((h) => h.textContent);
    expect(titulos).toEqual(['Tu progreso']);
    expect(progresoSvelte).toMatch(/tbody th small\s*\{[^}]*display:\s*block/);
  });

  it('las tablas se pueden desplazar con el teclado', async () => {
    await abrir();
    boton('Progreso').click();
    await tick();
    const tablas = [...document.querySelectorAll('.tabla')];
    expect(tablas.length).toBeGreaterThan(0);
    for (const t of tablas) {
      expect(t.getAttribute('tabindex')).toBe('0');
      expect(t.getAttribute('role')).toBe('region');
      expect(t.getAttribute('aria-label')).toBeTruthy();
    }
  });

  it('sin sesiones, «Trae tu copia de seguridad» lleva a las copias de Ajustes', async () => {
    // Sin sesiones no hay botón en la barra; se llega por el enlace de traer la copia.
    localStorage.setItem('libretype.recuerdos.1', JSON.stringify({ cero: 'hecha' }));
    await abrir({}, []);
    expect(boton('Progreso')).toBeUndefined();
    boton('Trae tu copia de seguridad').click();
    await tick();
    // A las copias de Ajustes, con el foco en el botón que las trae.
    expect(document.querySelector('#seccion-equipo')?.hasAttribute('hidden')).toBe(false);
    await vi.waitFor(() => expect(document.activeElement).toBe(boton('Importar copia de seguridad')));
    boton('Cerrar').click();
    await tick();
    // Y la próxima vez Ajustes se abre como siempre.
    boton('Ajustes').click();
    await tick();
    expect(document.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe('Ver mejor');
  });

  it('pedir borrar el progreso lleva el foco a Cancelar y cancelar lo devuelve', async () => {
    await abrir();
    await abrirEsteEquipo();
    boton('Borrar progreso').click();
    await tick();
    await tick();
    expect(document.activeElement).toBe(boton('Cancelar'));
    boton('Cancelar').click();
    await tick();
    await tick();
    expect(document.activeElement).toBe(boton('Borrar progreso'));
  });
});

describe('ajustes', () => {
  it('el control de tamaño dice el porcentaje, y lo elegido se marca con algo más que color', async () => {
    await abrir({ escala: 1.5 });
    boton('Ajustes').click();
    await tick();
    expect(document.querySelector('#tamano-rango')?.getAttribute('aria-valuetext')).toBe('150%');
    expect(document.querySelector('#panel-dialogo button[aria-pressed="true"]')).not.toBeNull();
  });

  it('con una sola distribución no hay nada que elegir, y la guardada no se toca', async () => {
    await abrir();
    boton('Ajustes').click();
    await tick();
    expect(document.querySelector('#panel-dialogo select')).toBeNull();
    expect(JSON.parse(localStorage.getItem('libretype.preferencias')!).layout).toBe('es-iso');
  });
});
