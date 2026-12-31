import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, tick, unmount } from 'svelte';
import PanelAjustes, { rutasDeRebote } from './PanelAjustes.svelte';
import panelSvelte from './PanelSuperpuesto.svelte?raw';
import { ES_ISO } from '../keyboard/layouts';
import { POR_DEFECTO, type Preferencias } from '../preferencias';
import { version } from '../../../package.json';

let componente: Record<string, unknown> | undefined;

afterEach(async () => {
  if (componente) await unmount(componente);
  componente = undefined;
  document.body.replaceChildren();
});

function montar(prefs: Partial<Preferencias> = {}, extra: Record<string, unknown> = {}) {
  const onCambiar = vi.fn();
  componente = mount(PanelAjustes, {
    target: document.body,
    props: {
      prefs: { ...POR_DEFECTO, ...prefs }, onCambiar, layoutId: 'es-iso', aprendidas: 0,
      gestorDelSistema: null, actualizador: null, estadoAct: { fase: 'inactivo' }, ...extra,
    },
  });
  flushSync();
  return onCambiar;
}

const pestanas = (): HTMLButtonElement[] => [...document.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const elegida = (): string | undefined => pestanas().find((p) => p.getAttribute('aria-selected') === 'true')?.textContent ?? undefined;
const aLaVista = (): string[] => [...document.querySelectorAll<HTMLElement>('[role="tabpanel"]')].filter((s) => !s.hidden).map((s) => s.id);

async function pulsar(key: string): Promise<KeyboardEvent> {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
  document.activeElement!.dispatchEvent(e);
  await tick();
  await tick();
  return e;
}

describe('las secciones de Ajustes', () => {
  it('abre en «Ver mejor», con una sola a la vista y cada pestaña enlazada con lo suyo', () => {
    montar();
    expect(pestanas().map((p) => p.textContent)).toEqual(['Ver mejor', 'Practicar', 'Sonido y tono', 'Este equipo']);
    expect(elegida()).toBe('Ver mejor');
    expect(aLaVista()).toEqual(['seccion-ver']);
    for (const p of pestanas()) {
      const panel = document.getElementById(p.getAttribute('aria-controls')!)!;
      expect(panel.getAttribute('role')).toBe('tabpanel');
      expect(panel.getAttribute('aria-labelledby')).toBe(p.id);
    }
    // Una sola parada de tabulador para las cuatro.
    expect(pestanas().map((p) => p.tabIndex)).toEqual([0, -1, -1, -1]);
  });

  it('a un lado se recorren con arriba y abajo, y con Inicio y Fin', async () => {
    montar();
    expect(document.querySelector('[role="tablist"]')?.getAttribute('aria-orientation')).toBe('vertical');
    pestanas()[0].focus();
    for (const [tecla, donde] of [
      ['ArrowDown', 'Practicar'], ['End', 'Este equipo'], ['ArrowDown', 'Ver mejor'],
      ['ArrowUp', 'Este equipo'], ['Home', 'Ver mejor'],
    ]) {
      expect((await pulsar(tecla)).defaultPrevented).toBe(true);
      expect(elegida(), tecla).toBe(donde);
      expect(document.activeElement?.textContent).toBe(donde);
    }
    expect((await pulsar('ArrowRight')).defaultPrevented).toBe(false);
  });

  it('con la letra grande van arriba y se recorren con izquierda y derecha', async () => {
    montar({ escala: 2 });
    expect(document.querySelector('[role="tablist"]')?.getAttribute('aria-orientation')).toBe('horizontal');
    pestanas()[0].focus();
    await pulsar('ArrowRight');
    expect(elegida()).toBe('Practicar');
    await pulsar('ArrowLeft');
    expect(elegida()).toBe('Ver mejor');
    // Abajo sigue sirviendo para desplazar.
    expect((await pulsar('ArrowDown')).defaultPrevented).toBe(false);
  });

  it('se puede abrir directamente en «Este equipo»', () => {
    montar({}, { seccionInicial: 'equipo' });
    expect(aLaVista()).toEqual(['seccion-equipo']);
  });
});

describe('lenguaje llano', () => {
  it('no queda ningún «Sistema» suelto, y lo automático dice de quién copia', () => {
    const onCambiar = montar({ tema: 'oscuro' });
    const textos = [...document.querySelectorAll('button')].map((b) => b.textContent?.trim());
    expect(textos).not.toContain('Sistema');
    const tema = document.querySelector('[aria-labelledby="theme-l"]')!;
    [...tema.querySelectorAll('button')].find((b) => b.textContent === 'Igual que el ordenador')!.click();
    expect(onCambiar).toHaveBeenCalledWith({ tema: 'auto' });
  });

  it('el descanso se dice donde sale ahora, no en una esquina', () => {
    montar();
    expect(document.querySelector('#pausa-l')?.closest('.field')?.textContent).toContain('al terminar una práctica o en la pausa');
    expect(document.body.textContent).not.toContain('esquina');
  });

  it('las teclas de rebote, solo las del sistema en uso; sin reconocerlo, todas', () => {
    const de = (ua: string) => rutasDeRebote(ua).map((r) => r.sistema);
    expect(de('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/120')).toEqual(['Windows']);
    expect(de('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605')).toEqual(['macOS']);
    expect(de('Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605')).toEqual(['GNOME', 'KDE']);
    expect(de('jsdom')).toEqual(['Windows', 'macOS', 'GNOME', 'KDE']);
    montar({}, { agente: 'jsdom' });
    expect(document.querySelector<HTMLDetailsElement>('.rutas')!.closest('details')!.open).toBe(false);
  });

  it('dice la versión, la licencia y cuántas teclas salen con soltura', () => {
    montar({}, { aprendidas: 7 });
    expect(document.querySelector('#seccion-equipo')?.textContent).toContain(`LibreType ${version}`);
    expect(document.querySelector('#seccion-equipo')?.textContent).toContain('licencia MIT');
    expect(document.querySelector('#seccion-practicar')?.textContent?.replace(/\s+/g, ' ')).toContain('con soltura: llevas 7.');
  });
});

describe('la distribución', () => {
  it('mientras haya una sola es un texto, no un desplegable', () => {
    montar();
    expect(document.querySelector('select')).toBeNull();
    expect(document.querySelector('#seccion-equipo')?.textContent).toContain(ES_ISO.name);
  });

  it('con más de una se elige, y se avisa del cambio', () => {
    const onCambiar = montar({}, { layouts: [ES_ISO, { ...ES_ISO, id: 'otra', name: 'Otra' }] });
    const select = document.querySelector<HTMLSelectElement>('select#layout')!;
    select.value = 'otra';
    select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(onCambiar).toHaveBeenCalledWith({ layout: 'otra' });
  });
});

describe('la caja del panel', () => {
  it('la de Ajustes tiene alto fijo: cambiar de sección no puede mover las pestañas', () => {
    expect(panelSvelte).toMatch(/\.caja-ajustes\s*\{[^}]*\n\s*height:\s*min\(/);
  });
});
