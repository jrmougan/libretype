/**
 * Integración de lo que entró con el roadmap de fases 0 a 3: cada bloque
 * comprueba que la pieza está conectada en la aplicación montada, no solo que
 * su módulo funciona por separado.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import App from './App.svelte';
import { catalogo } from './lib/lecciones/catalogo';
import { guardar, POR_DEFECTO, type Preferencias } from './lib/preferencias';
import { abrirEsteEquipo, boton, botonTamano, desdePausa, elegir, estado, irAInicio, saltarPresentacion, tituloPractica } from './pruebas/navegar';
import { conFallos } from './pruebas/teclear';

const SESION = {
  leccion: catalogo.primera.id, pctAcierto: 50, ppm: 10, aciertos: 50, escritos: 100, ms: 60000,
  terminadaEn: '2026-11-01T10:00:00.000Z',
};

let app: ReturnType<typeof App> | null = null;

async function abrir(prefs: Partial<Preferencias> = {}, sesiones: unknown[] = [SESION]): Promise<void> {
  localStorage.setItem('libretype.sesiones', JSON.stringify(sesiones));
  guardar({ ...POR_DEFECTO, tono: 'sobrio', ...prefs });
  app = mount(App, { target: document.body });
  await vi.waitFor(() => expect(document.querySelector('.escena .note[role="status"]')).toBeNull());
  await tick();
}

/** Abierta y ya practicando la primera lección. */
async function practicar(prefs: Partial<Preferencias> = {}, sesiones: unknown[] = [SESION]): Promise<void> {
  await abrir(prefs, sesiones);
  await elegir(catalogo.primera.id);
}

const campo = (): HTMLTextAreaElement => document.querySelector('textarea.capture')!;
const prefsGuardadas = (): Preferencias => JSON.parse(localStorage.getItem('libretype.preferencias')!);

/** Lo que hay que teclear ahora, sea el texto de la lección o uno generado. */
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
  document.documentElement.removeAttribute('style');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal');
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close');
});

describe('tamaño del texto', () => {
  it('se puede agrandar ya en la primera pantalla, antes de elegir nada', async () => {
    await abrir({ tono: null }, []);
    const grande = botonTamano('200%');
    expect(grande).toBeDefined();
    grande.click();
    await tick();
    expect(document.documentElement.style.getPropertyValue('--ui-scale')).toBe('2');
    expect(prefsGuardadas().escala).toBe(2);
  });

  it('la primera vez, el foco está en el título, que dice qué es esto', async () => {
    await abrir({ tono: null }, []);
    const titulo = document.querySelector<HTMLElement>('.bienvenida h2')!;
    expect(document.activeElement).toBe(titulo);
    expect(titulo.tabIndex).toBe(-1);
  });

  it('Ctrl y + sube la escala de la interfaz, y Ctrl y 0 la devuelve al 100%', async () => {
    await abrir();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '+', ctrlKey: true, cancelable: true }));
    await tick();
    expect(prefsGuardadas().escala).toBe(1.1);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: '0', ctrlKey: true, cancelable: true }));
    await tick();
    expect(prefsGuardadas().escala).toBe(1);
  });
});

describe('ocultar las métricas', () => {
  it('quita velocidad, precisión y avance de la barra, pero el resultado se enseña igual', async () => {
    await practicar({ ocultarMetricas: true });
    expect(document.querySelector('.metricas')).toBeNull();
    await teclear(textoMostrado());
    expect(document.querySelector('#resultado-desc')?.textContent).toMatch(/palabras por minuto/);
  });

  it('por defecto se ven, y Ajustes explica qué son las ppm', async () => {
    await practicar();
    expect(document.querySelector('.metricas')).not.toBeNull();
    await desdePausa('Ajustes');
    expect(document.querySelector('#panel-dialogo')?.textContent).toContain('ppm son palabras por minuto');
    boton('Ocultarlas').click();
    await tick();
    expect(prefsGuardadas().ocultarMetricas).toBe(true);
    expect(document.querySelector('.metricas')).toBeNull();
  });
});

describe('longitud de los textos de práctica', () => {
  const palabras = (): number => (document.querySelector('.text [aria-hidden="true"]')?.textContent ?? '')
    .split('\u00a0').filter(Boolean).length;

  it('la práctica continua genera textos cortos o largos según la preferencia', async () => {
    await abrir({ longitudTexto: 'corto' });
    await elegir('continua');
    expect(tituloPractica()).toBe('Repasar lo aprendido');
    expect(palabras()).toBe(10);
  });
});

describe('Esc para pausar desde el campo', () => {
  const esc = (): KeyboardEvent => new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });

  it('pausa, deja el foco en «Seguir» y al seguir vuelve al campo', async () => {
    await practicar();
    const principio = textoMostrado().slice(0, 3);
    await teclear(principio);
    campo().dispatchEvent(esc());
    await tick();
    await tick();
    expect(document.querySelector('.pausa-cartel')?.textContent).toContain('Práctica en pausa');
    expect(campo().disabled).toBe(true);
    const seguirBoton = document.querySelector<HTMLButtonElement>('.pausa-cartel button')!;
    expect(seguirBoton.textContent?.trim()).toBe('Seguir');
    expect(document.activeElement).toBe(seguirBoton);
    seguirBoton.click();
    await tick();
    await tick();
    expect(document.querySelector('.pausa-cartel')).toBeNull();
    expect(document.activeElement).toBe(campo());
    // Lo tecleado sigue ahí: pausar no es reiniciar.
    expect(campo().value).toBe(principio);
  });

  it('Esc fuera del campo no pausa: no hay manejador global de teclas', async () => {
    await practicar();
    window.dispatchEvent(esc());
    document.body.dispatchEvent(esc());
    await tick();
    expect(document.querySelector('.pausa-cartel')).toBeNull();
  });
});

describe('texto nuevo a partir del segundo intento', () => {
  const OTRA = { ...SESION, leccion: 'practica-continua' };
  const alfabeto = catalogo.alfabetoHasta(catalogo.primera.id);

  it('el primer contacto con una lección es su texto revisado a mano', async () => {
    await practicar({}, [OTRA]);
    expect(textoMostrado()).toBe(catalogo.primera.text);
  });

  it('una lección ya practicada se abre con un texto distinto, solo con teclas enseñadas', async () => {
    await practicar();
    const texto = textoMostrado();
    expect(texto).not.toBe(catalogo.primera.text);
    expect([...texto].filter((ch) => ch !== ' ' && !alfabeto.has(ch))).toEqual([]);
    for (const ch of catalogo.primera.nuevas) expect(texto).toContain(ch);
  });

  it('repetir tras terminar trae otro texto, y la sesión se guarda con el mismo identificador', async () => {
    await practicar({}, [OTRA]);
    await teclear(textoMostrado());
    boton('Repetir').click();
    await tick();
    await tick();
    const segundo = textoMostrado();
    expect(segundo).not.toBe(catalogo.primera.text);
    expect(document.activeElement).toBe(campo());
    await teclear(segundo);
    boton('Repetir').click();
    await tick();
    await tick();
    expect(textoMostrado()).not.toBe(segundo);
    const guardadas = JSON.parse(localStorage.getItem('libretype.sesiones')!) as { leccion: string }[];
    expect(guardadas.map((s) => s.leccion)).toEqual(['practica-continua', catalogo.primera.id, catalogo.primera.id]);
  });

  it('reiniciar a medias no cambia el texto: sigue siendo el mismo intento', async () => {
    await practicar();
    const texto = textoMostrado();
    await teclear(texto.slice(0, 4));
    await desdePausa('Empezar de nuevo');
    expect(textoMostrado()).toBe(texto);
    expect(campo().value).toBe('');
  });

  it('los textos largos alargan los intentos generados', async () => {
    await practicar({ longitudTexto: 'largo' });
    expect(textoMostrado().length).toBeGreaterThan(catalogo.primera.text.length * 1.5);
  });
});

describe('las teclas que más costaron en el intento', () => {
  const dialogo = (): string => document.querySelector('#dialogo-resultado')?.textContent ?? '';

  /** Teclea el texto, pero poniendo una x donde tocaba cada una de esas letras. */
  async function teclearFallando(letras: string): Promise<void> {
    await teclear(conFallos(textoMostrado(), (ch) => letras.includes(ch)));
  }

  it('un intento limpio no dice nada de teclas', async () => {
    await practicar();
    await teclear(textoMostrado());
    expect(dialogo()).not.toContain('costaron');
    expect([...document.querySelectorAll('#dialogo-resultado button')].map((b) => b.textContent))
      .toEqual([`Siguiente: ${catalogo.lecciones[1].title}`, 'Repetir', 'Inicio']);
  });

  it('nombra las teclas falladas, sin reprender, y ofrece practicarlas', async () => {
    await practicar();
    await teclearFallando('lf');
    expect(dialogo()).toContain('Las teclas que más costaron esta vez:');
    expect(dialogo()).toMatch(/la L y la F|la F y la L/);
    expect(dialogo()).toContain('Es normal; se asienta practicando.');

    [...document.querySelectorAll<HTMLButtonElement>('#dialogo-resultado button')]
      .find((b) => /^Practicar (la L y la F|la F y la L)$/.test(b.textContent!))!.click();
    await tick();
    await tick();
    expect(document.querySelector('#dialogo-resultado')).toBeNull();
    expect(tituloPractica()).toMatch(/^Practicar (la L y la F|la F y la L)$/);
    // Solo con lo ya enseñado: está en la primera lección.
    const alfabeto = catalogo.alfabetoHasta(catalogo.primera.id);
    expect([...textoMostrado()].filter((ch) => ch !== ' ' && !alfabeto.has(ch))).toEqual([]);
    expect(textoMostrado()).toMatch(/l/);
    expect(textoMostrado()).toMatch(/f/);
    expect(document.activeElement).toBe(campo());
  });

  it('lo fallado en un intento no se arrastra al siguiente', async () => {
    await practicar();
    await teclearFallando('lf');
    boton('Repetir').click();
    await tick();
    await tick();
    await teclear(textoMostrado());
    expect(dialogo()).not.toContain('costaron');
  });
});

describe('fluidez', () => {
  async function abrirFluidez(sesiones: unknown[] = [SESION]): Promise<void> {
    await abrir({}, sesiones);
    await elegir('fluidez');
  }
  const guardadas = (): { leccion: string }[] => JSON.parse(localStorage.getItem('libretype.sesiones')!);

  it('se abre desde Inicio, con palabras escribibles con lo ya enseñado', async () => {
    await abrirFluidez();
    expect(tituloPractica()).toBe('Coger soltura');
    const alfabeto = catalogo.alfabetoHasta(catalogo.primera.id);
    expect(textoMostrado().split(' ')).toHaveLength(20);
    expect([...textoMostrado()].filter((ch) => ch !== ' ' && !alfabeto.has(ch))).toEqual([]);
    expect(document.activeElement).toBe(campo());
  });

  it('la primera vez fija el ritmo; la siguiente se compara con él, no con una cifra fija', async () => {
    await abrirFluidez();
    await teclear(textoMostrado());
    const dialogo = (): string => document.querySelector('#dialogo-resultado')?.textContent ?? '';
    expect(dialogo()).toContain('Este es tu ritmo de hoy');
    expect(guardadas().at(-1)?.leccion).toBe('fluidez');

    boton('Otra práctica').click();
    await tick();
    await tick();
    expect(document.querySelector('#dialogo-resultado')).toBeNull();
    expect(document.querySelector('.drill')?.textContent).toContain('Tu ritmo habitual aquí');
    await teclear(textoMostrado());
    expect(dialogo()).toMatch(/ritmo habitual/);
  });

  it('una tanda no cuenta como lección del temario: ni objetivo ni desbloqueo', async () => {
    await abrirFluidez();
    await teclear(textoMostrado());
    const texto = document.querySelector('#dialogo-resultado')!.textContent!;
    expect(texto).not.toContain('Lección superada');
    expect(texto).not.toContain('Objetivo');
  });
});

describe('busca tu punto de partida', () => {
  const OTRA = { ...SESION, leccion: 'practica-continua' };
  const lecciones = catalogo.principal.lecciones;
  type Guardada = { leccion: string; escritos: number; ms: number };
  const guardadas = (): Guardada[] => JSON.parse(localStorage.getItem('libretype.sesiones')!);
  const superadas = (n: number): unknown[] => lecciones.slice(0, n).map((l) => ({ ...SESION, leccion: l.id, pctAcierto: 95 }));
  const tarjeta = (): string => document.querySelector('.prueba')?.textContent?.replace(/\s+/g, ' ') ?? '';

  async function abrirPrueba(sesiones: unknown[] = [OTRA]): Promise<void> {
    await abrir({}, sesiones);
    await elegir('colocacion');
  }
  async function pulsar(texto: string): Promise<void> {
    boton(texto).click();
    await tick();
    await tick();
  }
  const enParte = (n: number): Promise<void> => vi.waitFor(() =>
    expect(tituloPractica()).toBe(`Busca tu punto de partida · Parte ${n} de 5`));

  it('se explica antes de empezar, sin preguntar por la edad, y se puede no hacer', async () => {
    await abrirPrueba();
    expect(document.querySelector('.prueba h2')?.textContent).toBe('Busca tu punto de partida');
    expect(tarjeta()).not.toMatch(/%|velocidad|edad|años|niñ|mayor/i);
    expect(document.querySelector('textarea.capture')).toBeNull();

    await pulsar('Prefiero las lecciones');
    await saltarPresentacion();
    expect(tituloPractica()).toBe(lecciones[0].title);
    expect(guardadas()).toHaveLength(1);
  });

  it('las cinco partes bien hechas abren todo el temario y llevan a usarlo, no a la última lección', async () => {
    await abrirPrueba();
    await pulsar('Empezar la prueba');
    for (let n = 1; n <= 5; n++) {
      await enParte(n);
      expect(document.activeElement).toBe(campo());
      // Durante la prueba no hay cifras en la barra, ni diálogo de resultado ni récords.
      expect(document.querySelector('.metricas')).toBeNull();
      const antes = guardadas().length;
      const texto = textoMostrado();
      await teclear(texto);
      await vi.waitFor(() => expect(guardadas().length).toBeGreaterThan(antes));
      expect(document.querySelector('#dialogo-resultado')).toBeNull();
      await vi.waitFor(() => expect(guardadas().slice(antes).reduce((t, x) => t + x.escritos, 0)).toBe(texto.length));
    }
    await vi.waitFor(() => expect(tarjeta()).toContain('Ya conoces todo el teclado'));
    expect(guardadas().slice(1).map((x) => x.leccion)).toEqual(lecciones.map((l) => l.id));
    await pulsar('Coger soltura');
    expect(tituloPractica()).toBe('Coger soltura');
    await irAInicio();
    for (const l of lecciones) expect(estado(l.id), l.id).toBe('Superada');
  });

  it('una parte floja se puede repetir una vez; a la segunda se para y dice por dónde seguir', async () => {
    await abrirPrueba();
    await pulsar('Empezar la prueba');
    await teclear(textoMostrado());
    await enParte(2);
    await teclear(conFallos(textoMostrado()));
    await vi.waitFor(() => expect(tarjeta()).toContain('Parte 2 de 5'));
    expect(document.activeElement).toBe(document.querySelector('.prueba h2'));
    await pulsar('Probar otra vez');
    await enParte(2);
    expect(campo().value).toBe('');
    await teclear(conFallos(textoMostrado()));
    await vi.waitFor(() => expect(tarjeta()).toContain('Ya tienes tu punto de partida'));
    expect(boton('Probar otra vez')).toBeUndefined();
    expect(tarjeta()).not.toMatch(/%|fall|precisi/i);
    // Lo flojo no se apunta en ninguna lección, y lo abierto sigue abierto.
    expect(guardadas().slice(1).map((x) => x.leccion)).toEqual(lecciones.slice(0, 4).map((l) => l.id));

    await pulsar(`Ir a «${lecciones[4].title}»`);
    await saltarPresentacion();
    expect(tituloPractica()).toBe(lecciones[4].title);
    await irAInicio();
    expect(estado(lecciones[3].id)).toBe('Superada');
    expect(estado(lecciones[4].id)).toBe('Te toca');
    expect(estado(lecciones[5].id)).toBe('Se abre al superar la anterior');
  });

  it('«Empezar por aquí» lleva a esa lección sin repetir nada', async () => {
    await abrirPrueba();
    await pulsar('Empezar la prueba');
    await teclear(conFallos(textoMostrado()));
    await vi.waitFor(() => expect(tarjeta()).toContain(`«${lecciones[0].title}»`));
    await pulsar('Empezar por aquí');
    await saltarPresentacion();
    expect(tituloPractica()).toBe(lecciones[0].title);
    expect(guardadas()).toHaveLength(1);
  });

  it('quien ya superó lecciones empieza en su parte, y no se le guardan otra vez', async () => {
    await abrirPrueba(superadas(5));
    await pulsar('Empezar la prueba');
    await enParte(2);
    await teclear(textoMostrado());
    await enParte(3);
    await vi.waitFor(() => expect(guardadas().slice(5).map((x) => x.leccion)).toEqual(['oclusivas', 'consonantes']));
  });

  it('con todo el temario abierto la opción no se ofrece', async () => {
    await abrir({}, superadas(lecciones.length));
    expect(document.querySelector('.inicio')).not.toBeNull();
    expect(document.querySelector('.inicio')?.textContent).not.toContain('Busca tu punto de partida');
  });
});

describe('teclas recién dominadas', () => {
  const logro = (): string | undefined => document.querySelector('#dialogo-resultado .logro')?.textContent ?? undefined;
  // Todas dominadas menos la K, que está a un acierto rápido de pasar el umbral.
  const dominada = { intentos: 20, aciertos: 20, msTotal: 20 * 250 };
  const casi = { intentos: 7, aciertos: 7, msTotal: 7 * 250 };
  const REPOSO = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyL', 'Semicolon', 'Space'];

  it('al terminar se cuenta como logro la tecla que acaba de dejar de necesitar la letra', async () => {
    localStorage.setItem('libretype.teclas', JSON.stringify([...REPOSO.map((c) => [c, dominada]), ['KeyK', casi]]));
    await practicar();
    expect(textoMostrado()).toContain('k');
    await teclear(textoMostrado());
    expect(logro()).toBe('La K ya te sale con soltura: en el teclado verás un punto en su lugar.');
  });

  it('el espacio no sale en el logro: conserva su rótulo, y no habrá ningún punto que ver', async () => {
    // El texto revisado de la primera lección, que no cambia: la a, la l, la s, la d
    // y el espacio salen de sobra para dominarse en un solo intento limpio.
    await practicar({}, [{ ...SESION, leccion: 'practica-continua' }]);
    expect(textoMostrado()).toBe(catalogo.primera.text);
    await teclear(textoMostrado());
    expect(logro()).toBe('La L, la A, la S y la D ya te salen con soltura: en el teclado verás un punto en su lugar.');
  });

  it('sin ninguna tecla nueva dominada no se dice nada', async () => {
    await practicar();
    await teclear(conFallos(textoMostrado()));
    expect(logro()).toBeUndefined();
  });
});

describe('importar combinando', () => {
  it('junta la copia de otro equipo con lo que hay, y repetirlo no duplica', async () => {
    await abrir();
    await abrirEsteEquipo();
    const copia = JSON.stringify({
      version: 1,
      sesiones: [SESION, { ...SESION, leccion: catalogo.lecciones[1].id, terminadaEn: '2026-11-02T10:00:00.000Z' }],
      teclas: {},
    });
    const guardadas = (): unknown[] => JSON.parse(localStorage.getItem('libretype.sesiones')!);

    for (const esperado of ['Se ha añadido una práctica.', 'No traía ninguna práctica que no estuviera ya.']) {
      const input = document.querySelector<HTMLInputElement>('.copias input[type="file"]')!;
      Object.defineProperty(input, 'files', { configurable: true, value: [new File([copia], 'c.json')] });
      input.dispatchEvent(new Event('change', { bubbles: true }));
      await vi.waitFor(() => expect(boton('Combinar')).toBeDefined());
      boton('Combinar').click();
      await vi.waitFor(() => expect(document.querySelector('.copias [role="status"]')?.textContent)
        .toContain(esperado));
      expect(guardadas()).toHaveLength(2);
    }
  });
});
