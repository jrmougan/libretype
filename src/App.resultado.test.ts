/**
 * El final de cada intento con la aplicación montada: qué se dice, a dónde lleva cada
 * botón y qué no puede pasar por accidente. Los textos de cada caso, uno a uno, están en
 * `lib/resultado.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import App from './App.svelte';
import { catalogo } from './lib/lecciones/catalogo';
import { guardar, POR_DEFECTO, type Preferencias } from './lib/preferencias';
import { boton, botonPausar, desdePausa, elegir, saltarPresentacion, tituloPractica } from './pruebas/navegar';
import { conFallos } from './pruebas/teclear';

const lecciones = catalogo.principal.lecciones;
const sesion = (leccion: string, pctAcierto: number, ppm = 1) => ({
  leccion, pctAcierto, ppm, aciertos: 50, escritos: 100, ms: 60000, terminadaEn: '2026-12-20T10:00:00.000Z',
});

let app: ReturnType<typeof App> | null = null;

async function abrir(sesiones: unknown[], leccion: string, prefs: Partial<Preferencias> = {}): Promise<void> {
  localStorage.setItem('libretype.sesiones', JSON.stringify(sesiones));
  localStorage.setItem('libretype.recuerdos.1', JSON.stringify({ cero: 'hecha' }));
  guardar({ ...POR_DEFECTO, tono: 'sobrio', ...prefs });
  app = mount(App, { target: document.body });
  await vi.waitFor(() => expect(document.querySelector('.inicio')).not.toBeNull());
  await elegir(leccion);
}

const campo = (): HTMLTextAreaElement => document.querySelector('textarea.capture')!;
const textoMostrado = (): string =>
  document.getElementById(campo().getAttribute('aria-describedby')!)!.textContent!.replace(/^Texto: /, '');

/** `en` es el momento del evento, que es de donde sale la velocidad. */
async function teclear(texto: string, en?: number): Promise<void> {
  campo().value = texto;
  const e = new InputEvent('input', { bubbles: true });
  if (en !== undefined) Object.defineProperty(e, 'timeStamp', { value: en });
  campo().dispatchEvent(e);
  flushSync();
  await tick();
}
const dialogo = (): HTMLDialogElement | null => document.querySelector('#dialogo-resultado');
const titulo = (): string => document.getElementById('resultado-titulo')?.textContent ?? '';
const principal = (): HTMLButtonElement => dialogo()!.querySelector('.primario')!;
async function pulsar(b: HTMLButtonElement): Promise<void> { b.click(); await tick(); await tick(); flushSync(); }

beforeEach(() => {
  localStorage.clear();
  Object.defineProperties(HTMLDialogElement.prototype, {
    showModal: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.open = true; }) },
    close: { configurable: true, value: vi.fn(function (this: HTMLDialogElement) { this.open = false; }) },
  });
});

afterEach(async () => {
  vi.useRealTimers();
  if (app) await unmount(app);
  app = null;
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

describe('un solo mensaje, y cierto', () => {
  it('repetir una lección superada con todo fallado no dice que se ha superado', async () => {
    await abrir([sesion(lecciones[0].id, 95)], lecciones[0].id);
    await teclear(conFallos(textoMostrado()));
    expect(titulo()).toBe('Esta lección ya la tienes superada');
    expect(dialogo()!.textContent).not.toMatch(/Lección superada|más de práctica|Récord/);
    // Pero sigue superada: se puede seguir.
    expect(boton(`Siguiente: ${lecciones[1].title}`)).toBeDefined();
  });

  it('el primer intento no lleva récord; el segundo, más rápido y limpio, sí', async () => {
    // Dos trozos separados por `ms`: es lo que mide la velocidad.
    const aRitmo = async (ms: number) => {
      const t = textoMostrado();
      await teclear(t.slice(0, t.length / 2), 1000);
      await teclear(t, 1000 + ms);
    };
    await abrir([], lecciones[0].id);
    await aRitmo(1900);
    expect(titulo()).toBe('Lección superada');
    expect(document.querySelector('.chip-record')).toBeNull();
    await pulsar(boton('Repetir'));
    await aRitmo(300);
    expect(document.querySelector('.chip-record')?.textContent).toContain('Récord');
    await pulsar(boton('Repetir'));
    await aRitmo(1900);
    expect(document.querySelector('.chip-record')).toBeNull();
  });

  it('superar la última lección es un cierre, no una nota', async () => {
    const ultima = lecciones.at(-1)!;
    await abrir(lecciones.slice(0, -1).map((l) => sesion(l.id, 95)), ultima.id);
    await teclear(textoMostrado());
    expect(titulo()).toBe('Has completado el temario');
    expect(dialogo()!.querySelector('.cierre')).not.toBeNull();
    expect([...dialogo()!.querySelectorAll('button')].map((b) => b.textContent))
      .toEqual(['Coger soltura', 'Repetir', 'Tu propio texto', 'Inicio']);
    await pulsar(principal());
    expect(tituloPractica()).toBe('Coger soltura');
  });
});

describe('dos intentos seguidos sin llegar', () => {
  it('lo principal es un refuerzo corto, y al acabarlo se vuelve a la misma lección', async () => {
    await abrir([sesion('practica-continua', 95)], lecciones[0].id);
    const fallando = () => conFallos(textoMostrado(), (ch) => 'als'.includes(ch));
    await teclear(fallando());
    expect(principal().textContent).toBe('Repetir');
    await pulsar(principal());
    await teclear(fallando());
    expect(principal().textContent).toMatch(/^Practicar la [ALS] y la [ALS]$/);
    await pulsar(principal());
    expect(tituloPractica()).toMatch(/^Practicar la [ALS] y la [ALS]$/);
    await teclear(textoMostrado());
    expect(principal().textContent).toBe('Volver a la lección');
    await pulsar(principal());
    expect(tituloPractica()).toBe(lecciones[0].title);
    expect(dialogo()).toBeNull();
  });
});

describe('lo que costó', () => {
  const hechas = (n: number) => lecciones.slice(0, n).map((l) => sesion(l.id, 95));
  const secundario = (): string => dialogo()!.querySelector('.secundario')?.textContent ?? '';

  it('fallando solo las mayúsculas, se nombran y se practican ellas', async () => {
    await abrir(hechas(9), 'mayusculas');
    await teclear(conFallos(textoMostrado(), (ch) => /\p{Lu}/u.test(ch)));
    expect(secundario()).toContain('las mayúsculas');
    await pulsar(boton('Practicar las mayúsculas'));
    expect(tituloPractica()).toBe('Practicar las mayúsculas');
    const palabras = textoMostrado().split(' ');
    expect(palabras.filter((p) => /\p{Lu}/u.test(p)).length).toBeGreaterThanOrEqual(palabras.length / 2);
  });

  it('fallando las comillas de «Refranes» no se dice «el 2»', async () => {
    await abrir(hechas(13), 'refranes');
    await teclear(conFallos(textoMostrado(), (ch) => ch === '"'));
    expect(secundario()).toContain('las comillas');
    expect(dialogo()!.textContent).not.toMatch(/el 2/);
    expect(boton('Practicar las comillas')).toBeDefined();
  });

  it.each([['puntuacion', '¿', 'abrir interrogación'], ['simbolos', '@', 'la arroba']])(
    'superando %s con dos fallos en algo nuevo, se nombra y se ofrece practicarlo', async (id, signo, nombre) => {
      await abrir(hechas(lecciones.findIndex((l) => l.id === id)), id);
      let quedan = 2;
      // La e falla más, pero no es lo que enseña esta lección.
      let otras = 3;
      await teclear(conFallos(textoMostrado(), (ch) => (ch === signo && quedan-- > 0) || (ch === 'e' && otras-- > 0)));
      expect(titulo()).toMatch(/superada|completado/);
      expect(secundario()).toContain(`${nombre} y la E`);
      expect(boton(`Practicar ${nombre} y la E`)).toBeDefined();
      expect(boton('Repetir')).toBeDefined();
    });

  it('fallando solo la ü de «Las raras», se nombra la diéresis y se practica en palabras', async () => {
    const i = lecciones.findIndex((l) => l.id === 'raras');
    await abrir(hechas(i), 'raras');
    await teclear(conFallos(textoMostrado(), (ch) => ch === 'ü'));
    expect(secundario()).toContain('la diéresis (¨)');
    const boton = [...dialogo()!.querySelectorAll('button')].find((b) => b.textContent?.includes('Practicar la diéresis'))!;
    await pulsar(boton);
    expect(textoMostrado().split(' ').filter((p) => p.includes('ü')).length).toBeGreaterThan(3);
  });

  it('sin superar, se dice que ha ido mejor que las otras veces solo si es así', async () => {
    await abrir([sesion(lecciones[0].id, 40), sesion(lecciones[0].id, 60)], lecciones[0].id);
    const parte = (n: number) => conFallos(textoMostrado(), (_, i) => i % 10 < n);
    await teclear(parte(3));
    expect(dialogo()!.textContent).toContain('Has acertado más que las otras veces.');
    await pulsar(boton('Repetir'));
    await teclear(parte(5));
    expect(dialogo()!.textContent).not.toContain('otras veces');
  });
});

describe('volver al sitio de donde se venía', () => {
  it.each([['fluidez', 'Coger soltura'], ['continua', 'Repasar lo aprendido'], ['propio', 'Tu propio texto']])(
    'de un refuerzo salido de %s se vuelve ahí', async (modo, nombre) => {
      await abrir([sesion(lecciones[0].id, 95)], modo);
      if (modo === 'propio') {
        const editor = document.querySelector<HTMLTextAreaElement>('#texto-propio-input')!;
        editor.value = 'la sala da a la salsa';
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        await pulsar(boton('Empezar a teclear'));
      }
      await teclear(conFallos(textoMostrado(), (ch) => ch === 'a'));
      await pulsar(boton('Practicar la A'));
      await teclear(textoMostrado());
      expect(principal().textContent).toBe(`Volver a «${nombre}»`);
      await pulsar(principal());
      expect(tituloPractica()).toBe(nombre);
      expect(campo().value).toBe('');
    });

  it('de «Practicar las que cuestan», a la lección que toca', async () => {
    localStorage.setItem('libretype.teclas', JSON.stringify([['KeyA', { intentos: 30, aciertos: 10, msTotal: 30000 }]]));
    await abrir([sesion(lecciones[0].id, 95)], lecciones[0].id);
    await pulsar(document.querySelector<HTMLButtonElement>('.barra .ir-inicio')!);
    await pulsar(boton('Progreso'));
    await pulsar(boton('Practicar las que cuestan'));
    await teclear(textoMostrado());
    await pulsar(boton('Seguir con la lección'));
    await saltarPresentacion();
    expect(tituloPractica()).toBe(lecciones[1].title);
  });
});

describe('lo que se pulsa sin querer al acabar', () => {
  const tecla = (tipo: 'keydown' | 'keyup', key: string, code = key, extra = {}): KeyboardEvent => {
    const e = new KeyboardEvent(tipo, { key, code, bubbles: true, cancelable: true, ...extra });
    (document.activeElement ?? document.body).dispatchEvent(e);
    return e;
  };
  const acabar = async () => {
    await abrir([], lecciones[0].id);
    vi.useFakeTimers();
    await teclear(textoMostrado());
  };

  it('durante los primeros 700 ms, espacio e Intro no activan nada; después, sí', async () => {
    await acabar();
    expect(document.activeElement?.id).toBe('resultado-titulo');
    for (const [k, c] of [[' ', 'Space'], ['Enter', 'Enter']]) {
      principal().focus();
      expect(tecla('keydown', k, c).defaultPrevented).toBe(true);
    }
    vi.advanceTimersByTime(699);
    expect(tecla('keydown', 'Enter').defaultPrevented).toBe(true);
    vi.advanceTimersByTime(1);
    expect(document.activeElement).toBe(principal());
    // Pulsado antes de tiempo y soltado después: tampoco. Pulsado de nuevo, ya sí.
    expect(tecla('keyup', ' ', 'Space').defaultPrevented).toBe(true);
    expect(tecla('keydown', 'Enter', 'Enter', { repeat: true }).defaultPrevented).toBe(true);
    expect(tecla('keydown', 'Enter').defaultPrevented).toBe(false);
    expect(tecla('keydown', ' ', 'Space').defaultPrevented).toBe(false);
    expect(tecla('keyup', ' ', 'Space').defaultPrevented).toBe(false);
  });

  it('mientras siga pulsada la tecla con la que se acabó, tampoco', async () => {
    await abrir([], lecciones[0].id);
    vi.useFakeTimers();
    tecla('keydown', 's', 'KeyS');
    await teclear(textoMostrado());
    vi.advanceTimersByTime(2000);
    expect(tecla('keydown', 'Enter').defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe('resultado-titulo');
    tecla('keyup', 'a', 'KeyA');
    expect(document.activeElement?.id).toBe('resultado-titulo');
    tecla('keyup', 's', 'KeyS');
    expect(document.activeElement).toBe(principal());
    expect(tecla('keydown', 'Enter').defaultPrevented).toBe(false);
  });

  it('si nunca llega a soltarse, el diálogo acaba respondiendo igual', async () => {
    await abrir([], lecciones[0].id);
    vi.useFakeTimers();
    tecla('keydown', 's', 'KeyS');
    await teclear(textoMostrado());
    vi.advanceTimersByTime(5000);
    expect(document.activeElement).toBe(principal());
  });
});

describe('la sugerencia de descanso', () => {
  const sugerencia = (): Element | null => document.querySelector('.recordatorio');

  async function practicarUnRato(): Promise<void> {
    vi.useFakeTimers();
    await abrir([sesion(lecciones[0].id, 50)], lecciones[0].id, { recordatorioPausa: 15 });
    await teclear(textoMostrado().slice(0, 5));
    vi.advanceTimersByTime(15 * 60000);
    flushSync();
  }

  it('no sale al practicar: espera al resultado, y después la cuenta empieza de nuevo', async () => {
    await practicarUnRato();
    expect(sugerencia()).toBeNull();
    await teclear(textoMostrado());
    expect(sugerencia()?.closest('#dialogo-resultado')).not.toBeNull();
    expect(sugerencia()!.contains(document.activeElement)).toBe(false);
    await pulsar(boton('Repetir'));
    expect(sugerencia()).toBeNull();
    await teclear(textoMostrado());
    expect(dialogo()).not.toBeNull();
    expect(sugerencia()).toBeNull();
  });

  it('o sale en la tarjeta de pausa, con el foco en «Seguir»', async () => {
    await practicarUnRato();
    await pulsar(botonPausar());
    expect(sugerencia()?.closest('.pausa-cartel')).not.toBeNull();
    expect(document.querySelector('.tarjeta')?.getAttribute('aria-describedby')).toContain('pausa-descanso');
    expect(document.activeElement).toBe(boton('Seguir'));
    await pulsar(boton('Seguir'));
    await pulsar(botonPausar());
    expect(sugerencia()).toBeNull();
  });
});

describe('cambiar de texto a medias', () => {
  it('«Nuevo texto» pregunta con mucho escrito, y se puede seguir donde se estaba', async () => {
    await abrir([sesion(lecciones[0].id, 95)], 'continua');
    const texto = textoMostrado();
    await teclear(texto.slice(0, 30));
    await pulsar(boton('Nuevo texto'));
    expect(document.querySelector('#pausa-tit')?.textContent).toBe('¿Cambiamos de texto?');
    expect(document.activeElement).toBe(boton('Seguir practicando'));
    await pulsar(boton('Seguir practicando'));
    expect(textoMostrado()).toBe(texto);
    expect(campo().value).toBe(texto.slice(0, 30));

    await pulsar(boton('Nuevo texto'));
    await pulsar(boton('Cambiar de texto'));
    expect(document.querySelector('.pausa-cartel')).toBeNull();
    expect(campo().value).toBe('');
  });

  it('con poco escrito no pregunta', async () => {
    await abrir([sesion(lecciones[0].id, 95)], 'continua');
    await teclear(textoMostrado().slice(0, 5));
    await pulsar(boton('Nuevo texto'));
    expect(document.querySelector('.pausa-cartel')).toBeNull();
    expect(campo().value).toBe('');
  });

  it('cambiar el nivel del repaso también tira lo escrito, y también pregunta', async () => {
    await abrir([sesion(lecciones[0].id, 95)], 'continua');
    await teclear(textoMostrado().slice(0, 30));
    const select = document.querySelector<HTMLSelectElement>('#selector-nivel-practica')!;
    const antes = select.value;
    select.value = lecciones[0].id;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await tick();
    await tick();
    expect(document.querySelector('#pausa-tit')?.textContent).toBe('¿Cambiamos de texto?');
    expect(select.value).toBe(antes);
    await pulsar(boton('Cambiar de texto'));
    expect(select.value).toBe(lecciones[0].id);
    expect(campo().value).toBe('');
  });

  it('«Cambiar texto», en el texto propio, igual; al terminarlo ya no hay nada que perder', async () => {
    await abrir([sesion(lecciones[0].id, 95)], 'propio');
    const editor = document.querySelector<HTMLTextAreaElement>('#texto-propio-input')!;
    editor.value = 'esto es un texto mío bastante largo';
    editor.dispatchEvent(new Event('input', { bubbles: true }));
    await pulsar(boton('Empezar a teclear'));
    await teclear(textoMostrado().slice(0, 30));
    await pulsar(boton('Cambiar texto'));
    expect(document.querySelector('#pausa-tit')?.textContent).toBe('¿Cambiamos de texto?');
    await pulsar(boton('Seguir practicando'));
    await teclear(textoMostrado());
    expect(titulo()).toBe('Texto terminado');
    await pulsar(principal());
    expect(document.querySelector('#texto-propio-input')).not.toBeNull();
    expect(dialogo()).toBeNull();
  });
});

describe('el ratón', () => {
  /** Un clic como el del navegador: baja, pulsa, y el número de clic en `detail`. */
  async function clic(en: Element, detail = 1): Promise<{ bajada: boolean }> {
    const baja = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail });
    en.dispatchEvent(baja);
    en.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail }));
    await tick();
    await tick();
    flushSync();
    return { bajada: baja.defaultPrevented };
  }
  const pregunta = (): string | undefined => document.querySelector('#pausa-tit')?.textContent ?? undefined;

  it('pulsar fuera de un control devuelve el foco al campo; en pausa y con Tab, no', async () => {
    await abrir([sesion(lecciones[0].id, 95)], lecciones[0].id);
    for (const donde of ['.teclado svg', '.hint', '.escena', '.barra .titulo']) {
      campo().blur();
      expect((await clic(document.querySelector(donde)!)).bajada, donde).toBe(true);
      expect(document.activeElement, donde).toBe(campo());
    }
    // Un control se lleva el foco como siempre, y nadie se lo quita.
    expect((await clic(document.querySelector('.explica')!)).bajada).toBe(false);
    await elegir(lecciones[0].id);
    botonPausar().focus();
    expect(document.activeElement).toBe(botonPausar());
    await pulsar(botonPausar());
    expect((await clic(document.querySelector('.teclado svg')!)).bajada).toBe(false);
    expect(document.activeElement).toBe(boton('Seguir'));
  });

  it('el segundo clic no cuenta si cae en otro botón, y sí en el mismo', async () => {
    await abrir([sesion(lecciones[0].id, 95)], lecciones[0].id);
    await clic(document.querySelector('.barra .ir-inicio')!);
    const progreso = boton('Progreso');
    expect((await clic(progreso, 2)).bajada).toBe(true);
    expect(document.querySelector('#panel-dialogo')).toBeNull();
    // El mismo, sí: aquí abre y cierra.
    await clic(progreso);
    expect(document.querySelector('#panel-dialogo')).not.toBeNull();
    await clic(progreso, 2);
    expect(document.querySelector('#panel-dialogo')).toBeNull();
  });

  it('un doble clic pregunta y no contesta: ni en la barra ni en la tarjeta', async () => {
    await abrir([sesion(lecciones[0].id, 95)], lecciones[0].id);
    const escrito = textoMostrado().slice(0, 30);
    await teclear(escrito);
    const doble = async (b: () => Element): Promise<void> => {
      const primero = b();
      await clic(primero);
      await clic(primero.isConnected ? primero : b(), 2);
    };
    const inicio = () => document.querySelector('.barra .ir-inicio')!;
    await doble(inicio);
    await clic(inicio());
    expect(pregunta()).toBe('¿Lo dejamos aquí?');
    expect(campo().value).toBe(escrito);
    for (const [texto, titulo] of [['Empezar de nuevo', '¿Empezamos de nuevo?'], ['Salir al inicio', '¿Lo dejamos aquí?']]) {
      await pulsar(boton('Seguir practicando'));
      await pulsar(botonPausar());
      await doble(() => boton(texto));
      expect(pregunta()).toBe(titulo);
      expect(campo().value).toBe(escrito);
    }
    await clic(boton('Salir al inicio'));
    expect(document.querySelector('.inicio')).not.toBeNull();
  });
});

describe('cuando no se puede guardar', () => {
  it('la prueba también lo dice, aunque la última parte sí se guarde', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await abrir([], 'colocacion');
    await pulsar(boton('Empezar la prueba'));
    const original = Storage.prototype.setItem;
    const rotura = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, k, v) {
      if (k.startsWith('libretype.sesiones')) throw new Error('lleno');
      original.call(this, k, v);
    });
    await teclear(textoMostrado());
    await vi.waitFor(() => expect(tituloPractica()).toContain('Parte 2 de 5'));
    rotura.mockRestore();
    await teclear(textoMostrado());
    await vi.waitFor(() => expect(tituloPractica()).toContain('Parte 3 de 5'));
    await teclear(conFallos(textoMostrado()));
    await vi.waitFor(() => expect(document.querySelector('.prueba')).not.toBeNull());
    expect(document.querySelector('.prueba')?.textContent).toContain('No se ha podido guardar');
  });
});

it('la cabecera de la práctica ya no pone el porcentaje del idioma', async () => {
  await abrir([], lecciones[0].id);
  expect(document.querySelector('.drill')?.textContent).not.toContain('del español');
  await desdePausa('Seguir');
});
