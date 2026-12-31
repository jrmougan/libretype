import { describe, it, expect, vi, afterEach } from 'vitest';
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import Keyboard from './Keyboard.svelte';
import { ES_ISO, type KeyStep } from '../keyboard/layouts';

let componente: ReturnType<typeof Keyboard> | undefined;

afterEach(async () => {
  if (componente) await unmount(componente);
  componente = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

function montar(props: Partial<ComponentProps<typeof Keyboard>> = {}) {
  componente = mount(Keyboard, {
    target: document.body,
    props: {
      layout: ES_ISO,
      held: new Set<string>(),
      ...props,
    },
  });
  flushSync();
  return document.querySelector('svg.keyboard') as SVGSVGElement;
}

describe('Keyboard.svelte (Issue #36)', () => {
  describe('estructura SVG y accesibilidad', () => {
    it('renderiza un elemento SVG con role="img" y viewBox adecuado', () => {
      const svg = montar();
      expect(svg).not.toBeNull();
      expect(svg.getAttribute('role')).toBe('img');
      // Margen arriba (triángulo y anillo de la tecla siguiente) y a los lados
      // (el anillo sobresale de la tecla): dentro del viewBox, para que escalen.
      expect(svg.getAttribute('viewBox')).toMatch(/^-\d+ -\d+ \d+ \d+$/);
      expect(svg.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
    });

    it('etiqueta por defecto sin tecla activa', () => {
      const svg = montar({ next: null });
      expect(svg.getAttribute('aria-label')).toBe('Teclado en pantalla.');
    });

    it('etiqueta accesible cuando hay siguiente tecla', () => {
      const pasoA: KeyStep = {
        code: 'KeyA',
        char: 'a',
        finger: 'l-pinky',
        shift: false,
        altgr: false,
        dead: false,
      };
      const svg = montar({ next: pasoA });
      expect(svg.getAttribute('aria-label')).toBe(
        'Teclado en pantalla. Siguiente tecla: a, con el meñique izquierdo',
      );
    });

    it('etiqueta accesible para la barra espaciadora', () => {
      const pasoEspacio: KeyStep = {
        code: 'Space',
        char: ' ',
        finger: 'thumb',
        shift: false,
        altgr: false,
        dead: false,
      };
      const svg = montar({ next: pasoEspacio });
      expect(svg.getAttribute('aria-label')).toBe(
        'Teclado en pantalla. Siguiente tecla: espacio, con el pulgar',
      );
    });

    it('etiqueta accesible para tecla muerta (acento)', () => {
      const pasoAcento: KeyStep = {
        code: 'Quote',
        char: '´',
        finger: 'r-pinky',
        shift: false,
        altgr: false,
        dead: true,
      };
      const svg = montar({ next: pasoAcento });
      expect(svg.getAttribute('aria-label')).toBe(
        'Teclado en pantalla. Siguiente tecla: ´, con el meñique derecho. Es un acento: no aparecerá nada hasta la letra siguiente.',
      );
    });

    it('permite sobrescribir la etiqueta accesible mediante la prop etiqueta', () => {
      const svg = montar({ etiqueta: 'Colocación de manos: fila de reposo' });
      expect(svg.getAttribute('aria-label')).toBe('Colocación de manos: fila de reposo');
    });
  });

  describe('estados de las teclas (idle, next, pressed, error)', () => {
    it('muestra la tecla objetivo (next) rellena del dedo, con anillo y triángulo', () => {
      const pasoF: KeyStep = {
        code: 'KeyF',
        char: 'f',
        finger: 'l-index',
        shift: false,
        altgr: false,
        dead: false,
      };
      montar({ next: pasoF });

      const grupoF = document.querySelector('g.key.next');
      expect(grupoF).not.toBeNull();
      const texto = grupoF?.querySelector('text.main');
      expect(texto?.textContent).toBe('F');

      // Rellena del color del dedo y con la letra en el token que contrasta.
      expect(grupoF?.querySelector('rect.cap')?.getAttribute('fill')).toBe('var(--finger-l-index)');
      expect(texto?.getAttribute('fill')).toBe('var(--on-finger)');

      // No depende solo del color: lleva anillo y triángulo (señales de forma).
      const anillo = grupoF?.querySelector('rect.anillo');
      expect(anillo?.getAttribute('fill')).toBe('none');
      expect(anillo?.getAttribute('stroke')).toBe('var(--finger-l-index)');
      const triangulo = grupoF?.querySelector('path');
      expect(triangulo).not.toBeNull();
      expect(triangulo?.getAttribute('fill')).toBe('var(--on-finger)');
    });

    it('dibuja la tecla siguiente la última, para que su anillo quede encima', () => {
      const pasoF: KeyStep = {
        code: 'KeyF', char: 'f', finger: 'l-index', shift: false, altgr: false, dead: false,
      };
      montar({ next: pasoF });
      const grupos = document.querySelectorAll('g.key');
      expect(grupos[grupos.length - 1].classList.contains('next')).toBe(true);
    });

    it('marca la tecla como pressed cuando está en held', () => {
      montar({ held: new Set(['KeyJ']) });
      const grupoJ = document.querySelector('g.key.pressed');
      expect(grupoJ).not.toBeNull();
      expect(grupoJ?.querySelector('text.main')?.textContent).toBe('J');

      const rect = grupoJ?.querySelector('rect.cap');
      expect(rect?.getAttribute('fill')).toBe('var(--accent)');
      expect(grupoJ?.classList.contains('wrong')).toBe(false);
    });

    it('marca la tecla con error visual si lastWrong es true', () => {
      montar({ held: new Set(['KeyJ']), lastWrong: true });
      const grupoJ = document.querySelector('g.key.pressed.wrong');
      expect(grupoJ).not.toBeNull();

      const rect = grupoJ?.querySelector('rect.cap');
      expect(rect?.getAttribute('fill')).toBe('var(--error-bg)');
      expect(rect?.getAttribute('stroke')).toBe('var(--error)');
    });
  });

  describe('modificadores (Shift y AltGr)', () => {
    it.each([
      ['E', 'KeyE', 'l-middle', 'ShiftRight'],
      ['L', 'KeyL', 'r-ring', 'ShiftLeft'],
    ] as const)('para «%s» resalta solo la Mayús de la mano contraria', (char, code, finger, esperada) => {
      montar({ next: { code, char, finger, shift: true, altgr: false, dead: false } });

      const gruposMod = [...document.querySelectorAll<SVGGElement>('g.key.mod')];
      expect(gruposMod.map((g) => g.dataset.code)).toEqual([esperada]);

      // Las teclas modificadoras inactivas llevan borde discontinuo
      const rectMod = gruposMod[0].querySelector('rect.cap');
      expect(rectMod?.getAttribute('stroke-dasharray')).toBe('7 4');
    });

    it('resalta AltRight cuando next requiere altgr', () => {
      const pasoArroba: KeyStep = {
        code: 'Digit2',
        char: '@',
        finger: 'l-ring',
        shift: false,
        altgr: true,
        dead: false,
      };
      montar({ next: pasoArroba });

      const grupoAltGr = document.querySelector('g.key.mod');
      expect(['AltGr', 'Opción']).toContain(grupoAltGr?.querySelector('text')?.textContent);
    });
  });

  describe('rótulos', () => {
    it('las letras van en mayúscula, como impresas, y no se repiten arriba', () => {
      const svg = montar();
      const enye = svg.querySelector('g[data-code="Semicolon"]')!;
      expect([...enye.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['Ñ']);
      const uno = svg.querySelector('g[data-code="Digit1"]')!;
      expect([...uno.querySelectorAll('text')].map((t) => t.textContent)).toEqual(['!', '1', '|']);
    });

    it('«Bloq Mayús» va en dos líneas y se lee entero', () => {
      const texto = montar().querySelector('g[data-code="CapsLock"] text')!;
      expect([...texto.querySelectorAll('tspan')].map((t) => t.textContent)).toEqual(['Bloq', 'Mayús']);
    });
  });

  describe('teclas de la fila de reposo y colores por dedo', () => {
    it('lleva la muesca del relieve en la F y la J, y solo en ellas', () => {
      montar();
      // Como en el teclado de verdad: el relieve es lo que permite volver a la
      // fila de reposo sin mirar, y por eso solo lo llevan los dos índices.
      const conMuesca = Array.from(document.querySelectorAll('g.key'))
        .filter((g) => g.querySelector('rect.muesca'))
        .map((g) => g.querySelector('text.main')?.textContent);
      expect(conMuesca.sort()).toEqual(['F', 'J']);
    });

    it('las teclas de control van hundidas y con el rótulo centrado', () => {
      montar();
      const tab = Array.from(document.querySelectorAll('g.key.control')).find(
        (g) => g.querySelector('text')?.textContent?.trim() === 'Intro',
      );
      expect(tab?.querySelector('rect.cap')?.getAttribute('fill')).toBe('var(--surface-sunken)');
      expect(tab?.querySelector('text')?.classList.contains('small')).toBe(true);
    });

    it('las teclas de carácter se perfilan con el contorno de control (3:1)', () => {
      montar();
      const a = Array.from(document.querySelectorAll('g.key')).find(
        (g) => g.querySelector('text.main')?.textContent === 'A',
      );
      expect(a?.querySelector('rect.cap')?.getAttribute('fill')).toBe('color-mix(in srgb, var(--finger-l-pinky) var(--tinte-dedo), var(--surface))');
      expect(a?.querySelector('rect.cap')?.getAttribute('stroke')).toBe('var(--border-strong)');
    });

    it('incluye barras de color del dedo en las teclas', () => {
      montar();
      const grupoA = Array.from(document.querySelectorAll('g.key')).find(
        (g) => g.querySelector('text.main')?.textContent === 'A',
      );
      expect(grupoA).not.toBeUndefined();
      const rectDedo = grupoA!.querySelector('rect.dedo');
      expect(rectDedo?.getAttribute('fill')).toBe('var(--finger-l-pinky)');
    });
  });

  describe('teclas guía (guia) para lección cero', () => {
    it('resalta el grupo de teclas indicado en guia', () => {
      const guia = new Set(['KeyA', 'KeyS', 'KeyD', 'KeyF']);
      montar({ guia });

      // Las teclas en guía se renderizan con borde y fondo activos
      const grupos = Array.from(document.querySelectorAll('g.key'));
      const teclasResaltadas = grupos.filter((g) => {
        const main = g.querySelector('text.main')?.textContent;
        return main && ['A', 'S', 'D', 'F'].includes(main);
      });

      expect(teclasResaltadas).toHaveLength(4);
      for (const g of teclasResaltadas) {
        const rect = g.querySelector('rect.cap');
        expect(rect?.getAttribute('stroke')).toBe('var(--accent)');
      }
    });

    it('variante reposo: fondo suave y borde del dedo, letras centradas en mayúscula', () => {
      const guia = new Set(['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon']);
      montar({ guia, variante: 'reposo' });

      const s = Array.from(document.querySelectorAll('g.key.guia')).find(
        (g) => g.querySelector('text.main')?.textContent === 'S',
      );
      expect(s).not.toBeUndefined();
      const cap = s!.querySelector('rect.cap')!;
      expect(cap.getAttribute('stroke')).toBe('var(--finger-l-ring)');
      expect(cap.getAttribute('fill')).toBe('color-mix(in srgb, var(--finger-l-ring) 18%, var(--surface))');
      expect(s!.querySelector('text.main')?.classList.contains('centro')).toBe(true);
      // Sin las etiquetas pequeñas de Mayús y AltGr.
      expect(document.querySelector('text.sup')).toBeNull();
    });

    it('variante reposo: la F y la J se dibujan como la tecla siguiente', () => {
      const guia = new Set(['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon']);
      montar({ guia, variante: 'reposo' });
      const siguientes = Array.from(document.querySelectorAll('g.key.next'))
        .map((g) => g.querySelector('text.main')?.textContent);
      expect(siguientes.sort()).toEqual(['F', 'J']);
      expect(document.querySelectorAll('g.key.next path')).toHaveLength(2);
    });

    it('variante reposo: objetivos explícitos mandan sobre los de por defecto', () => {
      montar({ guia: new Set(['Space']), variante: 'reposo', objetivos: new Set(['Space']) });
      const siguientes = document.querySelectorAll('g.key.next');
      expect(siguientes).toHaveLength(1);
      expect(siguientes[0].querySelector('text')?.textContent?.trim()).toBe('Espacio');
    });

    it('sin variante, la guía no marca ninguna tecla como siguiente', () => {
      montar({ guia: new Set(['KeyF', 'KeyJ']) });
      expect(document.querySelector('g.key.next')).toBeNull();
    });
  });

  describe('retirada progresiva de ayuda visual (dominio)', () => {
    it('muestra letra completa con opacidad 1 cuando el dominio es 0', () => {
      montar();
      const textoA = Array.from(document.querySelectorAll('text.main')).find(
        (t) => t.textContent === 'A',
      );
      expect(textoA?.getAttribute('opacity')).toBe('1');
    });

    it('sustituye la letra por un punto cuando la tecla está dominada (opacidad 0)', () => {
      // dominio = 1.0 -> opacidad 0 según opacidadEtiqueta
      const dominios = new Map([['KeyA', 1.0]]);
      montar({ dominios });

      const grupoA = Array.from(document.querySelectorAll('g.key')).find(
        (g) => g.querySelector('text.main')?.textContent === 'A',
      );
      expect(grupoA).not.toBeUndefined();

      const textoA = grupoA?.querySelector('text.main');
      expect(textoA?.getAttribute('opacity')).toBe('0');

      // Comprueba el círculo en vez de dejar la tecla vacía
      const punto = grupoA?.querySelector('circle');
      expect(punto).not.toBeNull();
      expect(punto?.getAttribute('r')).toBe('3.5');
      expect(punto?.getAttribute('fill')).toBe('var(--fg-muted)');
    });

    it('una letra dominada vuelve a verse cuando se le pide el signo de AltGr', () => {
      const dominios = new Map([['KeyE', 1.0]]);
      const euro = { code: 'KeyE', shift: false, altgr: true, finger: 'l-middle' as const, char: '€', dead: false };
      const svg = montar({ dominios, next: euro });
      const textos = [...svg.querySelectorAll('g[data-code="KeyE"] text')].map((t) => t.textContent);
      expect(textos).toEqual(expect.arrayContaining(['E', '€']));
    });

    it('casi dominada: se atenúa pero no baja de 0,65 y sigue con letra', () => {
      montar({ dominios: new Map([['KeyA', 0.84]]) });
      const textoA = Array.from(document.querySelectorAll('text.main')).find(
        (t) => t.textContent === 'A',
      );
      expect(Number(textoA?.getAttribute('opacity'))).toBeGreaterThanOrEqual(0.65);
      expect(Number(textoA?.getAttribute('opacity'))).toBeLessThan(1);
    });
  });
});

describe('contraste de la tecla pulsada', () => {
  it('las etiquetas pequeñas cambian de color con el fondo de acento', () => {
    const svg = montar({ held: new Set(['KeyE']) });
    const pulsada = svg.querySelector('g.key.pressed')!;
    const alt = pulsada.querySelector('text.alt');
    expect(alt?.textContent).toBe('€');
    expect(alt?.getAttribute('fill')).toBe('var(--accent-fg)');
  });

  it('sobre el fondo de error, no: ese fondo es claro', () => {
    const svg = montar({ held: new Set(['KeyE']), lastWrong: true });
    expect(svg.querySelector('g.key.pressed text.alt')?.getAttribute('fill')).toBe('var(--fg-muted)');
  });
});

describe('acentos sueltos', () => {
  const tecla = (svg: SVGSVGElement, code: string) => svg.querySelector(`g[data-code="${code}"]`)!;
  const veces = (t: Element | null) => Number((t as SVGElement).style.getPropertyValue('--veces'));

  it('la tilde va agrandada y centrada, sin que cambie su tecla', () => {
    const svg = montar();
    const quote = tecla(svg, 'Quote');
    const cap = quote.querySelector('rect.cap')!;
    const tilde = quote.querySelector('text.main')!;
    expect(tilde.textContent).toBe('´');
    expect(veces(tilde)).toBeGreaterThan(3);
    expect(Number(tilde.getAttribute('x'))).toBe(Number(cap.getAttribute('x')) + Number(cap.getAttribute('width')) / 2);
    expect(cap.getAttribute('width')).toBe(tecla(svg, 'KeyA').querySelector('rect.cap')!.getAttribute('width'));
    expect(veces(quote.querySelector('text.sup'))).toBeGreaterThan(1);
    // Una letra corriente no lleva nada.
    expect((tecla(svg, 'KeyA').querySelector('text.main') as SVGElement).style.getPropertyValue('--veces')).toBe('');
  });

  it('en la lección cero, donde no se señala, sigue como estaba', () => {
    const svg = montar({ variante: 'reposo', guia: new Set(['KeyF', 'KeyJ']) });
    expect(veces(tecla(svg, 'Quote').querySelector('text.main'))).toBe(0);
  });
});

describe('los signos que se estrenan', () => {
  const rotulos = (code: string) =>
    [...document.querySelectorAll(`g[data-code="${code}"] text`)].map((t) => t.textContent);

  it('se escriben en su esquina, y solo ellos', () => {
    montar({ variante: 'reposo', guia: new Set(['Digit2', 'Digit5', 'KeyE', 'AltRight']), signos: new Set(['@', '€', '%']) });
    expect(rotulos('Digit2')).toEqual(['2', '@']);
    expect(rotulos('Digit5')).toEqual(['5', '%']);
    expect(rotulos('KeyE')).toEqual(['E', '€']);
    expect(document.querySelectorAll('text.estrena')).toHaveLength(3);
  });

  it('sin decir cuáles, no sale ninguno', () => {
    montar({ variante: 'reposo', guia: new Set(['Digit2']) });
    expect(rotulos('Digit2')).toEqual(['2']);
  });
});
