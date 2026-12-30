import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';
import Drill from './Drill.svelte';
import { ES_ISO } from '../keyboard/layouts';
import { replay, MACOS_ACUTE_A, LINUX_ACUTE_A } from '../keyboard/traces';
import { conFallos } from '../../pruebas/teclear';
import type { Stats } from '../keyboard/engine';

let componente: ReturnType<typeof Drill> | undefined;

afterEach(async () => {
  if (componente) await unmount(componente);
  componente = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function montar() {
  componente = mount(Drill, {
    target: document.body,
    props: { layout: ES_ISO, target: 'ás', titulo: 'Tildes' },
  });
  flushSync();
  return document.querySelector('textarea')!;
}

describe('texto largo dentro de su caja', () => {
  const rect = (top: number, bottom: number) => ({ top, bottom }) as DOMRect;

  /** jsdom no maqueta: se le dice dónde está cada carácter y cuánto ocupa la caja. */
  function conMaqueta(texto: string, lineaDe: (i: number) => number, altoCaja: number, altoTexto: number) {
    componente = mount(Drill, { target: document.body, props: { layout: ES_ISO, target: texto, titulo: 'Largo' } });
    flushSync();
    const campo = document.querySelector('textarea')!;
    const caja = document.querySelector<HTMLElement>('.text')!;
    Object.defineProperty(caja, 'clientHeight', { configurable: true, value: altoCaja });
    Object.defineProperty(caja, 'scrollHeight', { configurable: true, value: altoTexto });
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this === caja) return rect(100, 100 + altoCaja);
      const i = [...caja.querySelectorAll('.ch')].indexOf(this);
      // Como en un navegador: lo que se desplaza la caja, suben los caracteres.
      const top = 110 + lineaDe(Math.max(i, 0)) * 40 - caja.scrollTop;
      return rect(top, top + 30);
    });
    const teclear = async (hasta: number) => {
      campo.value = texto.slice(0, hasta);
      campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
      await tick();
    };
    return { caja, teclear };
  }

  it('lleva el cursor a la vista al salirse de la caja', async () => {
    // Sin esto, en cuanto el texto pasaba de lo que cabe en la caja, el cursor
    // seguía avanzando por debajo sin que se viera.
    const { caja, teclear } = conMaqueta('uno dos tres', (i) => Math.floor(i / 4), 50, 120);
    await teclear(9); // el cursor en «tres», tercera línea: fuera de una caja de 50
    expect(caja.scrollTop).toBe(80);
  });

  it('la línea del cursor va arriba aunque aún se vea: debajo queda lo que viene', async () => {
    // Con dos líneas a la vista, al pasar a la segunda no se veía nada por delante
    // hasta salirse de la caja. Ahora sube en cuanto se llega a ella.
    const { caja, teclear } = conMaqueta('uno dos tres', (i) => Math.floor(i / 4), 80, 120);
    await teclear(2);
    expect(caja.scrollTop).toBe(0);
    await teclear(5); // segunda línea: cabe en la caja, pero se pone arriba
    expect(caja.scrollTop).toBe(40);
    await teclear(6);
    expect(caja.scrollTop).toBe(40); // dentro de la misma línea no se mueve nada
  });

  it('si todo el texto cabe en la caja, no se desplaza nada', async () => {
    const { caja, teclear } = conMaqueta('uno dos tres', (i) => Math.floor(i / 4), 120, 120);
    await teclear(9);
    expect(caja.scrollTop).toBe(0);
  });

  it('no parte las palabras: cada una va entera en su envoltorio', () => {
    componente = mount(Drill, {
      target: document.body,
      props: { layout: ES_ISO, target: 'uno dos', titulo: 'Largo' },
    });
    flushSync();
    const palabras = [...document.querySelectorAll('.palabra')].map((p) => p.textContent);
    expect(palabras).toEqual(['uno\u00a0', 'dos']);
    expect(document.querySelectorAll('.ch')).toHaveLength(7);
  });
});

describe('foco de la lección', () => {
  it('no recupera el foco al salir hacia otro control ni hacia el fondo', () => {
    const campo = montar();
    expect(document.activeElement).toBe(campo);
    const boton = document.createElement('button');
    document.body.append(boton);
    const enfocar = vi.spyOn(campo, 'focus');

    boton.focus();
    campo.dispatchEvent(new FocusEvent('blur', { relatedTarget: boton }));
    campo.dispatchEvent(new FocusEvent('blur', { relatedTarget: null }));

    // jsdom no reproduce la trampa de Chromium/WebKit: hay que comprobar
    // también que el manejador no ha llamado a focus(), no solo el foco final.
    expect(enfocar).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(boton);
  });

  it('permite reanudar explícitamente sin borrar lo que ya se ha escrito', async () => {
    const campo = montar();
    campo.value = 'á';
    campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
    campo.blur();
    (componente as unknown as { enfocar: () => void }).enfocar();
    await tick();
    expect(document.activeElement).toBe(campo);
    expect(campo.value).toBe('á');
    expect(document.querySelector('.ch.current')?.textContent).toBe('s');
  });

  it.each([MACOS_ACUTE_A, LINUX_ACUTE_A])('conserva la composición: $description', async (traza) => {
    const campo = montar();
    let confirmado = false;
    replay(campo, traza, (paso) => {
      if (paso.type === 'compositionend') confirmado = true;
      flushSync();
      expect(document.querySelector('.ch.current')?.textContent).toBe(confirmado ? 's' : 'á');
    });
    await tick();
    expect(document.querySelector('.ch.correct')?.textContent).toBe('á');
    expect(document.querySelector('.ch.current')?.textContent).toBe('s');
  });
});

describe('accesibilidad de la lección (#15, #16)', () => {
  it('el campo tiene un nombre corto y el texto entero va como descripción', () => {
    const campo = montar();
    expect(campo.getAttribute('aria-label')).toBe('Campo de práctica: Tildes');
    expect(campo.getAttribute('aria-label')).not.toContain('ás');
    const idDesc = campo.getAttribute('aria-describedby')!;
    expect(document.getElementById(idDesc)?.textContent).toBe('Texto: ás');
    // La etiqueta que envuelve el campo no le pisa el nombre con otro aria-label.
    expect(campo.closest('label')?.hasAttribute('aria-label')).toBe(false);
  });

  it('mantiene elementos decorativos con aria-hidden para no inundar el lector de pantalla', () => {
    montar();
    const pista = document.querySelector('.hint');
    expect(pista?.getAttribute('aria-hidden')).toBe('true');

    const teclado = document.querySelector('.teclado');
    expect(teclado?.getAttribute('aria-hidden')).toBe('true');

    const enVivo = document.querySelector('.sr-only');
    expect(enVivo?.getAttribute('aria-live')).toBe('polite');
  });

  it('permite desactivar animaciones mediante las props de movimiento o animaciones', async () => {
    if (componente) await unmount(componente);
    componente = mount(Drill, {
      target: document.body,
      props: { layout: ES_ISO, target: 'ás', titulo: 'Tildes', animaciones: 'reducidas' },
    });
    flushSync();
    expect(document.querySelector('.drill.sin-animaciones')).not.toBeNull();
  });
});

describe('precisión y retroceso (issue #3)', () => {
  it('registra errores corregidos con retroceso en las métricas de la lección', async () => {
    let estadisticasFinales: any = null;
    componente = mount(Drill, {
      target: document.body,
      props: {
        layout: ES_ISO,
        target: 'as',
        titulo: 'Prueba',
        onDone: (s) => {
          estadisticasFinales = s;
        },
      },
    });
    flushSync();
    const campo = document.querySelector('textarea')!;

    // Escribe error 'x' en lugar de 'a'
    campo.value = 'x';
    campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();

    // Borra con retroceso
    campo.value = '';
    campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();

    // Escribe 'a' y luego 's' correctamente
    campo.value = 'a';
    campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();

    campo.value = 'as';
    campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();
    await tick();

    expect(estadisticasFinales).not.toBeNull();
    // Dos posiciones completadas, una de ellas a la primera: corregir no la hace buena.
    expect(estadisticasFinales.correct).toBe(1);
    expect(estadisticasFinales.typed).toBe(2);
    expect(estadisticasFinales.accuracy).toBe(50);
  });
});

describe('protección contra pegado en Drill (issue #4)', () => {
  it('previene el evento de pegado en el textarea', () => {
    const campo = montar();
    const pasteEv = new Event('paste', { cancelable: true, bubbles: true });
    campo.dispatchEvent(pasteEv);
    expect(pasteEv.defaultPrevented).toBe(true);
  });
});

describe('reporte de tiempos por tecla (issue #9)', () => {
  it('la primera tecla no reporta 0ms artificialmente al escribir', async () => {
    const reportes: { code: string; acierto: boolean; ms: number }[] = [];
    componente = mount(Drill, {
      target: document.body,
      props: {
        layout: ES_ISO,
        target: 'as',
        titulo: 'Prueba',
        onTecla: (code, acierto, ms) => {
          reportes.push({ code, acierto, ms });
        },
      },
    });
    flushSync();
    const campo = document.querySelector('textarea')!;

    const ev1 = new InputEvent('input', { bubbles: true });
    Object.defineProperty(ev1, 'timeStamp', { value: 1000 });
    campo.value = 'a';
    campo.dispatchEvent(ev1);
    flushSync();

    const ev2 = new InputEvent('input', { bubbles: true });
    Object.defineProperty(ev2, 'timeStamp', { value: 1350 });
    campo.value = 'as';
    campo.dispatchEvent(ev2);
    flushSync();
    await tick();

    expect(reportes.length).toBeGreaterThanOrEqual(2);
    for (const r of reportes) {
      expect(r.ms).toBeGreaterThan(0);
    }
    expect(reportes[0].ms).toBe(350);
  });
});

describe('reiniciar y pausar lección (issue #24)', () => {
  // El botón vive en la barra de `App`, que tiene su propio test: aquí se comprueba
  // lo que ese botón llama. Antes había dos botones con la misma etiqueta accesible.
  it('restart() reinicia el texto y las métricas', async () => {
    let statsReportadas: any = null;
    componente = mount(Drill, {
      target: document.body,
      props: {
        layout: ES_ISO,
        target: 'as',
        titulo: 'Prueba',
        onStats: (s) => { statsReportadas = s; },
      },
    });
    flushSync();
    const campo = document.querySelector('textarea')!;

    campo.value = 'a';
    campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
    flushSync();
    expect(campo.value).toBe('a');
    expect(statsReportadas.typed).toBe(1);

    (componente as unknown as { restart: () => void }).restart();
    flushSync();
    await tick();

    expect(campo.value).toBe('');
    expect(statsReportadas.typed).toBe(0);
    expect(statsReportadas.correct).toBe(0);
  });

  it('cuando está pausado deshabilita el campo y muestra el cartel de pausa', async () => {
    componente = mount(Drill, {
      target: document.body,
      props: {
        layout: ES_ISO,
        target: 'as',
        titulo: 'Prueba',
        pausado: true,
      },
    });
    flushSync();

    const campo = document.querySelector('textarea')!;
    expect(campo.disabled).toBe(true);

    const cartel = document.querySelector('.pausa-cartel');
    expect(cartel).not.toBeNull();
    expect(cartel?.textContent).toContain('Práctica en pausa');
  });
});

describe('pulido de la lección', () => {
  it('la tecla con la que se sale del campo no se queda encendida', async () => {
    const campo = montar();
    campo.dispatchEvent(new KeyboardEvent('keydown', { code: 'Tab', bubbles: true }));
    flushSync();
    expect(document.querySelector('g.key.pressed')).not.toBeNull();
    campo.dispatchEvent(new FocusEvent('blur'));
    flushSync();
    expect(document.querySelector('g.key.pressed')).toBeNull();
  });

  it('al empezar a teclear lleva el texto a la vista una sola vez por intento', async () => {
    const original = Element.prototype.scrollIntoView;
    const desplazar = vi.fn();
    Element.prototype.scrollIntoView = desplazar;
    try {
      const campo = montar();
      expect(desplazar).not.toHaveBeenCalled();
      for (const v of ['á', 'ás']) {
        campo.value = v;
        campo.dispatchEvent(new InputEvent('input', { bubbles: true }));
        flushSync();
      }
      expect(desplazar).toHaveBeenCalledTimes(1);
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it('el aviso de foco perdido no le estorba al lector de pantalla', () => {
    montar();
    expect(document.querySelector('.aviso-foco')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('Esc pausa desde el campo', () => {
  function montarConPausa() {
    const onPausar = vi.fn();
    componente = mount(Drill, {
      target: document.body,
      props: { layout: ES_ISO, target: 'ás', titulo: 'Tildes', onPausar },
    });
    flushSync();
    return { campo: document.querySelector('textarea')!, onPausar };
  }

  const esc = (init: KeyboardEventInit = {}) =>
    new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true, ...init });

  it('Esc en el campo pide la pausa y no deja que el motor haga nada más', () => {
    const { campo, onPausar } = montarConPausa();
    const ev = esc();
    campo.dispatchEvent(ev);
    expect(onPausar).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(true);
  });

  it('a mitad de un acento, Esc es del método de entrada y no pausa', () => {
    const { campo, onPausar } = montarConPausa();
    campo.dispatchEvent(esc({ isComposing: true }));
    campo.dispatchEvent(esc({ keyCode: 229 }));
    // Composición en curso según el propio motor (el ´ ya está en el campo).
    campo.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    campo.value = '´';
    campo.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
    flushSync();
    campo.dispatchEvent(esc());
    expect(onPausar).not.toHaveBeenCalled();
  });

  it('Esc fuera del campo no lo escucha nadie: no hay manejador global', () => {
    const { onPausar } = montarConPausa();
    document.body.dispatchEvent(esc());
    window.dispatchEvent(esc());
    expect(onPausar).not.toHaveBeenCalled();
  });

  it('las demás teclas pasan sin tocar', () => {
    const { campo, onPausar } = montarConPausa();
    const ev = new KeyboardEvent('keydown', { key: 'a', code: 'KeyA', bubbles: true, cancelable: true });
    campo.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(onPausar).not.toHaveBeenCalled();
  });
});

describe('filtro de temblor en el campo', () => {
  function montarFiltro(ignorarRepeticion: boolean) {
    componente = mount(Drill, {
      target: document.body,
      props: { layout: ES_ISO, target: 'aab', titulo: 'Prueba', ignorarRepeticion },
    });
    flushSync();
    return document.querySelector('textarea')!;
  }

  function escribe(campo: HTMLTextAreaElement, data: string, t: number): boolean {
    vi.spyOn(performance, 'now').mockReturnValue(t);
    const ev = new InputEvent('beforeinput', { inputType: 'insertText', data, bubbles: true, cancelable: true });
    campo.dispatchEvent(ev);
    return ev.defaultPrevented;
  }

  it('activado, cancela el rebote antes de que llegue al campo', () => {
    const campo = montarFiltro(true);
    expect(escribe(campo, 'a', 1000)).toBe(false);
    expect(escribe(campo, 'a', 1040)).toBe(true);
    expect(escribe(campo, 'a', 1200)).toBe(false);
  });

  it('apagado (por defecto) no toca nada', () => {
    const campo = montarFiltro(false);
    expect(escribe(campo, 'a', 1000)).toBe(false);
    expect(escribe(campo, 'a', 1010)).toBe(false);
  });

  it.each([MACOS_ACUTE_A, LINUX_ACUTE_A])('activado, no estorba a la composición del acento: $description', async (traza) => {
    // Las trazas reales de los dos motores, con el filtro puesto: el acento a
    // medias no avanza y la á se confirma igual que sin él.
    componente = mount(Drill, {
      target: document.body,
      props: { layout: ES_ISO, target: 'ás', titulo: 'Tildes', ignorarRepeticion: true },
    });
    flushSync();
    const campo = document.querySelector('textarea')!;
    let confirmado = false;
    replay(campo, traza, (paso) => {
      if (paso.type === 'compositionend') confirmado = true;
      flushSync();
      expect(document.querySelector('.ch.current')?.textContent).toBe(confirmado ? 's' : 'á');
    });
    await tick();
    expect(document.querySelector('.ch.correct')?.textContent).toBe('á');
  });

  it('activado, nunca cancela una entrada de composición', () => {
    const campo = montarFiltro(true);
    for (const inputType of ['insertCompositionText', 'insertFromComposition']) {
      for (const t of [1000, 1010]) {
        vi.spyOn(performance, 'now').mockReturnValue(t);
        const ev = new InputEvent('beforeinput', { inputType, data: 'á', bubbles: true, cancelable: true });
        campo.dispatchEvent(ev);
        expect(ev.defaultPrevented, inputType).toBe(false);
      }
    }
  });
});

/** Una lección montada y lo que cuenta hacia fuera. */
function leccion(target: string, props: Record<string, unknown> = {}) {
  const teclas: [string, boolean, number][] = [];
  const estado: { fin: Stats | null; vivo: Stats | null } = { fin: null, vivo: null };
  componente = mount(Drill, {
    target: document.body,
    props: {
      layout: ES_ISO, target, titulo: 'Prueba',
      onDone: (s: Stats) => { estado.fin = s; },
      onStats: (s: Stats) => { estado.vivo = s; },
      onTecla: (code: string, acierto: boolean, ms: number) => { teclas.push([code, acierto, ms]); },
      ...props,
    },
  });
  flushSync();
  const campo = document.querySelector('textarea')!;
  /** Pone el campo como lo dejaría el navegador; `t`, el sello del evento. */
  const poner = (valor: string, t?: number): void => {
    const ev = new InputEvent('input', { bubbles: true });
    if (t !== undefined) Object.defineProperty(ev, 'timeStamp', { value: t });
    campo.value = valor;
    campo.dispatchEvent(ev);
    flushSync();
  };
  /** Pulsa una tecla con su `keydown` y, si nadie la cancela, la escribe. */
  const pulsar = (key: string, init: KeyboardEventInit = {}): boolean => {
    const ev = new KeyboardEvent('keydown', {
      key, code: /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key, bubbles: true, cancelable: true, ...init,
    });
    campo.dispatchEvent(ev);
    flushSync();
    if (!ev.defaultPrevented && [...key].length === 1) poner(campo.value + key);
    return ev.defaultPrevented;
  };
  const vivo = (): string => document.querySelector('.sr-only[aria-live]')!.textContent!;
  const pista = (): string | null | undefined => document.querySelector('.hint .titulo')?.textContent;
  const resaltadas = (): (string | undefined)[] =>
    [...document.querySelectorAll<SVGGElement>('g.key.next, g.key.mod')].map((g) => g.dataset.code).sort();
  return { campo, poner, pulsar, vivo, pista, resaltadas, teclas, estado };
}

describe('el cursor espera', () => {
  it('con una letra repetida la lección termina, con un solo fallo', async () => {
    const l = leccion('la casa');
    l.poner('la caasa');
    await tick();
    expect(l.estado.fin).toMatchObject({ typed: 7, correct: 6, accuracy: 86 });
    // Un aviso por tecla y posición: la s falló una vez y corregirla no la apunta.
    expect(l.teclas.filter(([c]) => c === 'KeyS').map(([, ok]) => ok)).toEqual([false]);
    expect(l.teclas).toHaveLength(7);
  });

  it('con todo fallado a la primera también termina', async () => {
    const l = leccion('casa');
    l.poner(conFallos('casa'));
    await tick();
    expect(l.estado.fin).toMatchObject({ typed: 4, correct: 0, accuracy: 0 });
  });

  it('avisa del carácter que se pedía y de qué pulsación suya es', () => {
    const avisos: unknown[][] = [];
    const l = leccion('Áa', { onTecla: (code: string, ok: boolean, _ms: number, ch: string, paso: number) => avisos.push([code, ok, ch, paso]) });
    l.poner('x');
    l.poner('xÁa');
    expect(avisos).toEqual([['Quote', false, 'Á', 0], ['KeyA', false, 'Á', 1], ['KeyA', true, 'a', 0]]);
  });

  it('no termina hasta acertar la última', async () => {
    const l = leccion('as');
    l.poner('ax');
    await tick();
    expect(l.estado.fin).toBeNull();
    expect(l.estado.vivo).toMatchObject({ typed: 1, accuracy: 50 });
    l.poner('axs');
    await tick();
    expect(l.estado.fin).toMatchObject({ typed: 2, correct: 1 });
  });

  it('la posición fallada se ve como cursor y como fallo; superada, con su marca y sin rojo', () => {
    const l = leccion('a b');
    l.poner('ax');
    const cursor = document.querySelector('.ch.current')!;
    expect(cursor.classList.contains('wrong')).toBe(true);
    // El espacio fallado lleva la clase que le dibuja el signo.
    expect(cursor.classList.contains('espacio')).toBe(true);
    l.poner('ax ');
    expect(cursor.className).toMatch(/\bcorrected\b/);
    expect(document.querySelector('.ch.wrong')).toBeNull();
    expect(document.querySelector('.ch.current')?.textContent).toBe('b');
  });

  it('la pista cambia al fallar y a la tercera espera, y la región viva dice lo mismo', () => {
    const l = leccion('sa');
    l.poner('s');
    l.poner('sx');
    expect(l.pista()).toBe('Aquí va la A, con el meñique izquierdo');
    expect(l.vivo()).toBe(l.pista());
    l.poner('sxx');
    l.poner('sxxx');
    expect(l.pista()).toBe('Te espero aquí: la A, con el meñique izquierdo');
    expect(l.vivo()).toBe(l.pista());
  });

  it('la región viva no se queda muda: ni al repetir un fallo ni en la letra doble', () => {
    const l = leccion('lla');
    const nodos = [...document.querySelectorAll('.sr-only[aria-live] span')];
    const conTexto = (): number => nodos.findIndex((n) => n.textContent !== '');
    l.poner('l');
    expect(l.vivo()).toBe('Otra vez l, con el anular derecho');
    l.poner('lx');
    const antes = conTexto();
    l.poner('lxx'); // La misma frase: tiene que entrar por el otro nodo.
    expect(l.vivo()).toBe('Aquí va la L, con el anular derecho');
    expect(conTexto()).not.toBe(antes);
  });
});

describe('teclas que se cancelan en el campo', () => {
  it('Intro, flechas, Inicio, Fin y páginas no hacen nada', () => {
    const l = leccion('la casa');
    l.poner('la');
    for (const k of ['Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']) {
      expect(l.pulsar(k), k).toBe(true);
    }
    expect(l.campo.value).toBe('la');
  });

  it('el salto de línea tampoco entra si llega sin su keydown', () => {
    const l = leccion('la');
    const ev = new InputEvent('beforeinput', { inputType: 'insertLineBreak', bubbles: true, cancelable: true });
    l.campo.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
  });

  it('una letra mantenida entra una vez; Retroceso sí repite', () => {
    const l = leccion('la');
    expect(l.pulsar('l')).toBe(false);
    for (let i = 0; i < 5; i++) expect(l.pulsar('l', { repeat: true })).toBe(true);
    expect(l.campo.value).toBe('l');
    expect(l.pulsar('Backspace', { repeat: true })).toBe(false);
    expect(l.pulsar('Dead', { repeat: true })).toBe(false);
  });

  it('Tab, Esc sin pausa, Retroceso y los atajos siguen siendo del sistema', () => {
    const l = leccion('la');
    for (const [k, init] of [
      ['Tab', {}], ['Tab', { shiftKey: true }], ['Escape', {}], ['Backspace', {}],
      ['+', { ctrlKey: true }], ['+', { ctrlKey: true, repeat: true }],
      ['ArrowLeft', { altKey: true }], ['c', { metaKey: true }],
    ] as [string, KeyboardEventInit][]) {
      const ev = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init });
      l.campo.dispatchEvent(ev);
      expect(ev.defaultPrevented, k).toBe(false);
    }
  });

  it('deshacer y rehacer se cancelan, por el teclado y por el menú', () => {
    // En WebKit, Ctrl+Z vaciaba el campo entero.
    const l = leccion('la casa');
    l.poner('la');
    for (const init of [
      { key: 'z', ctrlKey: true }, { key: 'z', metaKey: true }, { key: 'Z', ctrlKey: true, shiftKey: true },
      { key: 'Z', metaKey: true, shiftKey: true }, { key: 'y', ctrlKey: true },
    ]) expect(l.pulsar(init.key, init), JSON.stringify(init)).toBe(true);
    for (const inputType of ['historyUndo', 'historyRedo']) {
      const ev = new InputEvent('beforeinput', { inputType, bubbles: true, cancelable: true });
      l.campo.dispatchEvent(ev);
      expect(ev.defaultPrevented, inputType).toBe(true);
    }
    expect(l.campo.value).toBe('la');
    // Sin Ctrl son letras.
    expect(l.pulsar('z')).toBe(false);
  });

  it('durante una composición tampoco se toca deshacer', () => {
    const l = leccion('á');
    const historia = (init: InputEventInit = {}): boolean => {
      const ev = new InputEvent('beforeinput', { inputType: 'historyUndo', bubbles: true, cancelable: true, ...init });
      l.campo.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    expect(historia({ isComposing: true })).toBe(false);
    expect(l.pulsar('z', { ctrlKey: true, isComposing: true })).toBe(false);
    expect(l.pulsar('z', { ctrlKey: true, keyCode: 229 })).toBe(false);
    l.campo.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    flushSync();
    expect(historia()).toBe(false);
    expect(l.pulsar('z', { ctrlKey: true })).toBe(false);
  });

  it('durante una composición no se cancela nada', () => {
    const l = leccion('á');
    for (const k of ['Enter', 'ArrowLeft', 'Home']) {
      expect(l.pulsar(k, { isComposing: true })).toBe(false);
      expect(l.pulsar(k, { keyCode: 229 })).toBe(false);
    }
    l.campo.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
    flushSync();
    expect(l.pulsar('Enter')).toBe(false);
    expect(l.pulsar('ArrowLeft')).toBe(false);
    const ev = new InputEvent('beforeinput', { inputType: 'insertLineBreak', bubbles: true, cancelable: true });
    l.campo.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
  });
});

describe('Bloq Mayús', () => {
  const AVISO = 'Bloq Mayús está puesto: púlsala una vez para quitarla';

  it('avisa, señala la tecla, no baja la precisión y se va al quitarlo', () => {
    const l = leccion('la casa');
    for (const k of 'LA CASA') l.pulsar(k, { modifierCapsLock: true });
    expect(l.pista()).toBe(AVISO);
    expect(l.vivo()).toBe(AVISO);
    expect(l.resaltadas()).toEqual(['CapsLock']);
    expect(l.estado.vivo).toMatchObject({ typed: 0, accuracy: 100 });
    expect(document.querySelector('.ch.wrong')).toBeNull();
    expect(l.teclas).toEqual([]);

    // Linux aún lo da por puesto en la propia tecla que lo quita.
    l.pulsar('CapsLock', { modifierCapsLock: true });
    expect(l.pista()).toBe('«l» con el anular derecho');
    l.pulsar('l');
    l.pulsar('a');
    expect(l.estado.vivo).toMatchObject({ typed: 2, correct: 2, accuracy: 100 });
  });

  it('si el evento no lo dice, dos letras que solo difieren en la caja bastan', () => {
    const l = leccion('la casa');
    l.poner('L');
    expect(l.pista()).not.toBe(AVISO);
    l.poner('LA');
    expect(l.pista()).toBe(AVISO);
    expect(l.estado.vivo?.accuracy).toBe(100);
    l.poner('LAl');
    expect(l.pista()).toBe('«a» con el meñique izquierdo');
    expect(l.estado.vivo).toMatchObject({ typed: 1, accuracy: 100 });
  });

  it('en macOS se quita con el keyup, que es lo único que llega', () => {
    const l = leccion('la');
    l.pulsar('L', { modifierCapsLock: true });
    expect(l.pista()).toBe(AVISO);
    l.campo.dispatchEvent(new KeyboardEvent('keyup', { key: 'CapsLock', code: 'CapsLock', bubbles: true }));
    flushSync();
    expect(l.pista()).toBe('«l» con el anular derecho');
  });
});

describe('mayúsculas', () => {
  it.each([['E', ['KeyE', 'ShiftRight']], ['L', ['KeyL', 'ShiftLeft']]] as const)(
    'la %s señala solo la Mayús de la otra mano y nombra los dos dedos', (letra, teclas) => {
      const l = leccion(letra);
      expect(l.resaltadas()).toEqual(teclas);
      expect(l.pista()).toMatch(/^Mayús con el meñique (izquierdo|derecho) y [EL] con el \S+ (izquierdo|derecho)$/);
      expect(l.vivo()).toBe(l.pista());
    });
});

describe('la pausa no falsea la velocidad', () => {
  const TEXTO = 'la casa sala';
  let ahora = 0;
  beforeEach(() => { vi.spyOn(performance, 'now').mockImplementation(() => ahora); });

  /** Teclea a 100 ms por letra, parando 6 s antes de las posiciones de `pausas`. */
  async function correr(pausas: number[]): Promise<Stats> {
    ahora = 1000;
    // Un fichero `.test.ts` no compila runas: el conjunto reactivo hace de prop.
    const pausado = new SvelteSet<'si'>();
    let fin: Stats | null = null;
    componente = mount(Drill, {
      target: document.body,
      props: {
        layout: ES_ISO, target: TEXTO, titulo: 'Pausa', onDone: (s: Stats) => { fin = s; },
        get pausado() { return pausado.has('si'); },
      },
    });
    flushSync();
    const campo = document.querySelector('textarea')!;
    for (let i = 0; i < TEXTO.length; i++) {
      if (pausas.includes(i)) {
        pausado.add('si');
        flushSync();
        ahora += 6000;
        pausado.clear();
        flushSync();
      }
      ahora += 100;
      const ev = new InputEvent('input', { bubbles: true });
      Object.defineProperty(ev, 'timeStamp', { value: ahora });
      campo.value = TEXTO.slice(0, i + 1);
      campo.dispatchEvent(ev);
      flushSync();
    }
    await tick();
    await unmount(componente!);
    componente = undefined;
    return fin!;
  }

  it.each([
    ['antes de la primera letra', [0], 0],
    ['a mitad', [5], 1],
    ['dos veces', [3, 8], 2],
  ] as const)('%s: ni un milisegundo de menos, y como mucho 2 s de más', async (_n, pausas, contadas) => {
    const sin = await correr([]);
    const con = await correr([...pausas]);
    expect(sin.elapsedMs).toBe(1100);
    expect(con.elapsedMs).toBeGreaterThanOrEqual(sin.elapsedMs);
    expect(con.elapsedMs - sin.elapsedMs).toBeLessThanOrEqual(2000 * contadas);
    expect(con.wpm).toBeLessThanOrEqual(sin.wpm);
  });
});
