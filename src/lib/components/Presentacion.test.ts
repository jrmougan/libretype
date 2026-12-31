import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { ES_ISO } from '../keyboard/layouts';
import { catalogo } from '../lecciones/catalogo';
import Presentacion from './Presentacion.svelte';

let app: ReturnType<typeof Presentacion> | null = null;
const onProbar = vi.fn();
const onTexto = vi.fn();

function montar(id: string, momento?: 'nueva' | 'conocidas' | 'consulta'): HTMLElement {
  app = mount(Presentacion, {
    target: document.body,
    props: { leccion: catalogo.leccion(id)!, layout: ES_ISO, momento, onProbar, onTexto },
  });
  flushSync();
  return document.querySelector('.presentacion')!;
}
const botones = (): string[] => [...document.querySelectorAll('button')].map((b) => b.textContent!.trim());

afterEach(async () => {
  if (app) await unmount(app);
  app = null;
  document.body.replaceChildren();
  vi.clearAllMocks();
});

describe('Presentacion', () => {
  it('el foco va al principal, que se describe con los gestos', () => {
    const raiz = montar('oclusivas');
    const principal = document.activeElement as HTMLButtonElement;
    expect(principal.textContent).toBe('Probar las teclas');
    const gestos = document.getElementById(principal.getAttribute('aria-describedby')!)!;
    expect(gestos.querySelectorAll('li')).toHaveLength(3);
    expect(document.getElementById(raiz.getAttribute('aria-labelledby')!)?.textContent).toBe('Teclas nuevas: C, M y P');
    principal.click();
    expect(onProbar).toHaveBeenCalledOnce();
    document.querySelectorAll('button')[1].click();
    expect(onTexto).toHaveBeenCalledOnce();
  });

  it('señala las nuevas; con muchas, sin convertirlas todas en «la siguiente»', async () => {
    montar('tildes');
    expect([...document.querySelectorAll('.key.next')].map((k) => k.getAttribute('data-code'))).toEqual(['Quote']);
    await unmount(app!);
    montar('numeros');
    expect(document.querySelectorAll('.key.next')).toHaveLength(0);
    expect(document.querySelectorAll('.key.guia')).toHaveLength(10);
  });

  it('las teclas enseñan los signos que presenta, y las demás lecciones siguen igual', async () => {
    const estrenados = () => [...document.querySelectorAll('.estrena')].map((t) => t.textContent).sort();
    for (const [id, signos] of [
      ['simbolos', ['%', '@', '€']], ['puntuacion', ['!', '?', '¿']], ['raras', ['¨']], ['reposo', []], ['tildes', []],
    ] as const) {
      montar(id);
      expect(estrenados(), id).toEqual([...signos].sort());
      await unmount(app!);
      app = null;
    }
  });

  it('cada momento tiene su salida, y consultar a medias no ofrece tirar el texto', async () => {
    montar('nasales', 'conocidas');
    expect(document.querySelector('h2')?.textContent).toBe('Ya las conoces');
    expect(botones()).toEqual(['Empezar la lección', 'Probarlas otra vez']);
    await unmount(app!);
    montar('nasales', 'consulta');
    expect(botones()).toEqual(['Volver al texto']);
    expect(document.querySelectorAll('li')).toHaveLength(2);
  });
});
