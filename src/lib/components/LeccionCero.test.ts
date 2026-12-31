import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import LeccionCero from './LeccionCero.svelte';
import { ES_ISO } from '../keyboard/layouts';
import { PASOS, REPOSO } from '../leccion-cero';

let componente: ReturnType<typeof LeccionCero> | undefined;

afterEach(async () => {
  if (componente) await unmount(componente);
  componente = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const CON_REPOSO = PASOS.findIndex((p) => (p.pide?.length ?? 0) > 2);
const CON_RELIEVES = PASOS.findIndex((p) => p.pide?.length === 2);
const CON_PALABRA = PASOS.findIndex((p) => p.palabra);

function montar(pasoInicial = 0, extra = {}): void {
  componente = mount(LeccionCero, { target: document.body, props: { layout: ES_ISO, pasoInicial, ...extra } });
  flushSync();
}
const boton = (texto: string) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === texto);
const campo = () => document.querySelector('textarea.captura') as HTMLTextAreaElement;
const titulo = () => document.querySelector('#cero-tit')!.textContent;
const voz = () => document.querySelector('.prueba [aria-live]')!.textContent!.trim();
const pide = () => document.querySelector('.pide, .ok')!.textContent!.replace(/\s+/g, ' ').trim();

/** Devuelve si la tecla siguió su curso: `false` es que se canceló. */
function pulsar(code: string, extra: KeyboardEventInit = {}): boolean {
  const paso = campo().dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...extra }));
  campo()?.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }));
  flushSync();
  return paso;
}
async function clic(texto: string): Promise<void> {
  boton(texto)!.click();
  await tick();
  flushSync();
  await tick();
}

describe('LeccionCero: limpieza de teclas retenidas en blur (issue #10)', () => {
  it.each([
    ['el campo', () => campo().dispatchEvent(new FocusEvent('blur', { bubbles: true }))],
    ['la ventana', () => window.dispatchEvent(new Event('blur'))],
  ])('limpia las teclas pulsadas al perder el foco %s', (_que, perder) => {
    montar(CON_RELIEVES);
    campo().dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyF', bubbles: true, cancelable: true }));
    flushSync();
    expect(document.querySelectorAll('.key.pressed').length).toBeGreaterThan(0);

    perder();
    flushSync();
    expect(document.querySelectorAll('.key.pressed').length).toBe(0);
  });
});

describe('LeccionCero: la pantalla de colocación (dirección visual 1a)', () => {
  it('dice en qué paso está con texto, no solo con los puntos', () => {
    montar(CON_REPOSO);
    const cuenta = `paso ${CON_REPOSO + 1} de ${PASOS.length}`;
    expect(document.querySelector('.etapa')?.textContent).toBe(`Antes de empezar · ${cuenta}`);
    // La cabecera es quien lo anuncia; los puntos y su cuenta son solo para la vista.
    expect(document.querySelector('.etapa')?.closest('[aria-live]')?.getAttribute('aria-live')).toBe('polite');
    expect(document.querySelector('.progreso-pasos')?.getAttribute('aria-hidden')).toBe('true');
    expect(document.querySelector('.cuenta')?.textContent).toBe(cuenta);

    // Hechos, actual y pendientes se distinguen por clase (forma), no solo color.
    const estados = [...document.querySelectorAll('.puntos li')]
      .map((p) => (p.classList.contains('hecho') ? 'h' : p.classList.contains('actual') ? 'a' : '-'));
    expect(estados.join('')).toBe('h'.repeat(CON_REPOSO) + 'a' + '-'.repeat(PASOS.length - CON_REPOSO - 1));
  });

  it('enseña cada tecla pedida en una teja del color de su dedo, con el dedo escrito', () => {
    montar(CON_RELIEVES);
    const tejas = [...document.querySelectorAll<HTMLElement>('.prueba .teja')];
    expect(tejas).toHaveLength(2);
    expect(tejas[0].style.getPropertyValue('--dedo')).toBe('var(--finger-l-index)');
    expect(tejas[1].style.getPropertyValue('--dedo')).toBe('var(--finger-r-index)');
    // Leída de corrido sigue siendo una frase, con el nombre de cada dedo.
    expect(pide()).toMatch(/^Pulsa .+ \(.*índice.*\) y luego .+ \(.*índice.*\)$/);
  });

  it('ofrece saltar la comprobación hasta que se completa, y entonces seguir', async () => {
    montar(CON_RELIEVES);
    expect(boton('Saltar esta comprobación')).toBeDefined();
    expect(boton('Siguiente')).toBeUndefined();

    for (const code of ['KeyF', 'KeyJ']) pulsar(code);
    expect(document.querySelector('.prueba.completa')).not.toBeNull();
    expect(document.querySelector('.prueba .ok')?.textContent).toContain('Eso es');
    expect(boton('Saltar esta comprobación')).toBeUndefined();
    expect(boton('Siguiente')).toBeDefined();

    // El foco sigue en el campo, así que Intro también vale.
    pulsar('Enter');
    await tick();
    expect(titulo()).toBe(PASOS[CON_RELIEVES + 1].titulo);
  });

  it('un paso guardado que ya no existe cae al primero', () => {
    montar(99);
    expect(titulo()).toBe(PASOS[0].titulo);
  });
});

describe('LeccionCero: el foco', () => {
  it('pulsar con el ratón la tecla dibujada deja el foco en el campo', () => {
    montar(CON_REPOSO);
    campo().blur();
    document.querySelector('.lamina')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(document.activeElement).toBe(campo());
  });

  it('nunca se queda en el documento: va al campo o, si no hay, al título', async () => {
    montar();
    for (let i = 0; i < PASOS.length; i++) {
      const esperado = PASOS[i].pide || PASOS[i].palabra ? campo() : document.querySelector('#cero-tit');
      expect(esperado).not.toBeNull();
      expect(document.activeElement, PASOS[i].titulo).toBe(esperado);
      if (i < PASOS.length - 1) await clic(boton('Siguiente') ? 'Siguiente' : 'Saltar esta comprobación');
    }
    await clic('Anterior');
    expect(document.activeElement).not.toBe(document.body);
  });

  it('el campo dice qué hay que pulsar', () => {
    for (const p of [CON_REPOSO, CON_RELIEVES, CON_PALABRA]) {
      montar(p);
      const descripcion = document.getElementById(campo().getAttribute('aria-describedby')!)!;
      expect(descripcion.textContent).toMatch(/[Pp]ulsa/);
      void unmount(componente!);
      componente = undefined;
      document.body.replaceChildren();
    }
  });
});

describe('LeccionCero: las teclas que no son una respuesta', () => {
  it.each([
    ['ShiftLeft', { shiftKey: true }], ['Tab', { shiftKey: true }], ['ControlLeft', { ctrlKey: true }],
    ['BracketRight', { ctrlKey: true }], ['NumpadAdd', { ctrlKey: true }], ['AltRight', {}],
  ])('%s sigue su curso y no dice nada', (code, extra) => {
    montar(CON_RELIEVES);
    expect(pulsar(code, extra)).toBe(true);
    expect(voz()).toBe('');
    expect(document.querySelector('.key.wrong')).toBeNull();
  });

  it('una que sí lo es y no toca se cuenta sin reñir, también dos veces seguidas', () => {
    montar(CON_RELIEVES);
    expect(pulsar('KeyG')).toBe(false);
    const primera = document.querySelector('.prueba [aria-live]')!.textContent;
    expect(primera).toMatch(/^Esa no es\. Busca la F y la J con el relieve/);
    pulsar('KeyG');
    // Idéntica, la región viva se callaría.
    expect(document.querySelector('.prueba [aria-live]')!.textContent).not.toBe(primera);
  });
});

describe('LeccionCero: la fila de reposo', () => {
  it('pide las ocho de una en una, con su dedo, y lo dice al lado', () => {
    montar(CON_REPOSO);
    const nombres = ['A', 'S', 'D', 'F', 'J', 'K', 'L', 'Ñ'];
    REPOSO.forEach((code, n) => {
      expect(pide()).toMatch(new RegExp(`^Pulsa la ${nombres[n]} \\(`));
      expect(document.querySelectorAll('.manos .activo')).toHaveLength(1);
      pulsar(code);
      if (n < 7) expect(voz()).toContain(`Bien, esa es la ${nombres[n]}. Ahora la ${nombres[n + 1]}, con el `);
    });
    expect(document.querySelector('.prueba.completa')).not.toBeNull();
  });

  it('una tecla que no responde no impide probar las demás ni seguir', async () => {
    montar(CON_REPOSO);
    for (const code of REPOSO.slice(1)) pulsar(code);
    expect(pide()).toMatch(/^Pulsa la A /);
    await clic('Saltar esta comprobación');
    expect(titulo()).toBe(PASOS[CON_REPOSO + 1].titulo);
  });
});

describe('LeccionCero: «Si te equivocas»', () => {
  it('se falla, el cursor espera, y se sigue sin borrar', () => {
    montar(CON_PALABRA);
    const [a, b, c] = PASOS[CON_PALABRA].palabra!;
    const cursor = () => [...document.querySelectorAll('.letra')].findIndex((l) => l.classList.contains('cursor'));
    expect(pide()).toMatch(/^Equivócate a propósito/);

    pulsar('KeyG');
    expect(cursor()).toBe(0);
    expect(document.querySelector('.letra.espera')).not.toBeNull();
    expect(pide()).toContain(`El cursor te espera en la ${a.comoSeLlama}`);

    // Retroceso ni avanza ni es otro fallo.
    pulsar('Backspace');
    expect(cursor()).toBe(0);
    expect(voz()).toContain('no hace falta');

    pulsar(a.code);
    expect(cursor()).toBe(1);
    expect(document.querySelector('.letra.espera')).toBeNull();
    pulsar(b.code);
    pulsar(c.code);
    expect(pide()).toContain('Has fallado, has seguido y no ha pasado nada');
  });

  it('quien no quiere equivocarse también termina', () => {
    montar(CON_PALABRA);
    for (const l of PASOS[CON_PALABRA].palabra!) pulsar(l.code);
    expect(document.querySelector('.prueba.completa')).not.toBeNull();
  });

  it('no guarda nada', () => {
    const guardar = vi.spyOn(Storage.prototype, 'setItem');
    montar(CON_PALABRA);
    pulsar('KeyG');
    for (const l of PASOS[CON_PALABRA].palabra!) pulsar(l.code);
    expect(guardar).not.toHaveBeenCalled();
  });
});

describe('LeccionCero: doble clic', () => {
  const raton = async (texto: string, detail: number): Promise<void> => {
    boton(texto)!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail }));
    await tick();
    flushSync();
  };

  it('el segundo clic no se salta una lámina, ni adelante ni atrás', async () => {
    montar();
    await raton('Siguiente', 1);
    await raton('Siguiente', 2);
    expect(titulo()).toBe(PASOS[1].titulo);
    await raton('Anterior', 2);
    expect(titulo()).toBe(PASOS[1].titulo);
    await raton('Anterior', 1);
    expect(titulo()).toBe(PASOS[0].titulo);
  });

  it('tampoco cuando el primero ha cambiado el botón que hay debajo', async () => {
    montar(CON_REPOSO);
    await raton('Saltar esta comprobación', 2);
    expect(titulo()).toBe(PASOS[CON_REPOSO].titulo);
  });

  it('Intro y Espacio, que llegan con 0, siguen avanzando', async () => {
    montar();
    await raton('Siguiente', 0);
    expect(titulo()).toBe(PASOS[1].titulo);
  });
});
