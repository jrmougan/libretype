import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet, flushSync, mount, unmount } from 'svelte';
import SelectConfirmado from './SelectConfirmado.svelte';

let c: ReturnType<typeof SelectConfirmado> | undefined;

afterEach(async () => {
  if (c) await unmount(c);
  c = undefined;
  document.body.replaceChildren();
});

/** Tres opciones: es la lista la que importa, no lo que haya en ella. */
const children = createRawSnippet(() => ({
  render: () => '<optgroup label="x"><option value="a">A</option><option value="b">B</option><option value="c">C</option></optgroup>',
}));

function montar(onElegir: (v: string) => void): HTMLSelectElement {
  c = mount(SelectConfirmado, { target: document.body, props: { id: 's', valor: 'a', pista: 'Pulsa Intro', onElegir, children } });
  flushSync();
  return document.querySelector('select')!;
}

describe('recorrer con el teclado no cambia de lección (WCAG 3.2.2)', () => {
  const tecla = (s: HTMLSelectElement, key: string): KeyboardEvent => {
    const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    s.dispatchEvent(e);
    return e;
  };
  /** Lo que hace el motor con la lista cerrada: `change` en el turno del `keydown`. */
  const flecha = (s: HTMLSelectElement, opcion: string): void => {
    tecla(s, 'ArrowDown');
    s.value = opcion;
    s.dispatchEvent(new Event('change', { bubbles: true }));
    flushSync();
  };
  const pista = () => document.querySelector('.pista')!.textContent!.trim();

  it('la flecha solo deja marcada la opción, y lo dice', () => {
    const onElegir = vi.fn();
    const s = montar(onElegir);
    flecha(s, 'b');
    expect(onElegir).not.toHaveBeenCalled();
    expect(s.value).toBe('b');
    expect(pista()).toContain('Intro');
  });

  it('Intro abre lo marcado', () => {
    const onElegir = vi.fn();
    const s = montar(onElegir);
    flecha(s, 'b');
    flecha(s, 'c');
    expect(tecla(s, 'Enter').defaultPrevented).toBe(true);
    expect(onElegir).toHaveBeenCalledExactlyOnceWith('c');
  });

  it('Intro sin nada marcado no hace nada: es el motor quien abre la lista', () => {
    const onElegir = vi.fn();
    const s = montar(onElegir);
    expect(tecla(s, 'Enter').defaultPrevented).toBe(false);
    expect(onElegir).not.toHaveBeenCalled();
  });

  it.each([
    ['Esc', (s: HTMLSelectElement) => { tecla(s, 'Escape'); }],
    ['salir con Tab', (s: HTMLSelectElement) => { s.dispatchEvent(new FocusEvent('blur')); }],
  ])('%s vuelve a lo que sigue abierto sin abandonar nada', (_n, salir) => {
    const onElegir = vi.fn();
    const s = montar(onElegir);
    flecha(s, 'b');
    salir(s);
    flushSync();
    expect(onElegir).not.toHaveBeenCalled();
    expect(s.value).toBe('a');
    expect(pista()).toBe('');
  });

  it('la flecha que no dispara `change`, como la de WebKit tras Esc, también marca', async () => {
    const onElegir = vi.fn();
    const s = montar(onElegir);
    flecha(s, 'b');
    await new Promise((r) => setTimeout(r, 0));
    tecla(s, 'Escape');
    flushSync();
    tecla(s, 'ArrowDown');
    s.value = 'b';
    await new Promise((r) => setTimeout(r, 0));
    flushSync();
    expect(pista()).toContain('Intro');
    tecla(s, 'Enter');
    expect(onElegir).toHaveBeenCalledExactlyOnceWith('b');
  });

  it('con el ratón, elegir es elegir', () => {
    const onElegir = vi.fn();
    const s = montar(onElegir);
    s.value = 'b';
    s.dispatchEvent(new Event('change', { bubbles: true }));
    expect(onElegir).toHaveBeenCalledExactlyOnceWith('b');
  });

  it('si `change` llega después de la pulsación, como en la lista nativa de macOS, también', async () => {
    const onElegir = vi.fn();
    const s = montar(onElegir);
    tecla(s, 'ArrowDown');
    await new Promise((r) => setTimeout(r, 0));
    s.value = 'b';
    s.dispatchEvent(new Event('change', { bubbles: true }));
    expect(onElegir).toHaveBeenCalledExactlyOnceWith('b');
  });
});
