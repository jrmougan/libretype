import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { boton } from '../../pruebas/navegar';
import PruebaColocacion from './PruebaColocacion.svelte';

const PARTES = ['Letras básicas', 'Tildes y consonantes', 'Alfabeto completo', 'Mayúsculas y puntuación', 'Números y símbolos'];
let c: Record<string, unknown> | null = null;

function montar(props: Partial<ComponentProps<typeof PruebaColocacion>> = {}) {
  const avisos = { onEmpezar: vi.fn(), onSeguir: vi.fn(), onModo: vi.fn() };
  c = mount(PruebaColocacion, {
    target: document.body,
    props: { fase: 'antes', partes: PARTES, actual: 0, avanza: false, seguirEn: 'Tildes', ...avisos, ...props },
  });
  flushSync();
  return avisos;
}
const texto = (): string => document.querySelector('.prueba')!.textContent!.replace(/\s+/g, ' ');
const botones = (): string[] => [...document.querySelectorAll('.prueba button')].map((b) => b.textContent!.trim());

afterEach(async () => {
  if (c) await unmount(c);
  c = null;
  document.body.replaceChildren();
});

describe('PruebaColocacion', () => {
  it('antes de empezar enseña las partes y cuáles ya están superadas', () => {
    montar({ actual: 2 });
    const filas = [...document.querySelectorAll('.partes li')];
    expect(filas).toHaveLength(5);
    expect(filas[0].textContent).toContain('superada');
    expect(filas[2].getAttribute('aria-current')).toBe('step');
    expect(texto()).toContain('Empiezas por la parte 3 de 5');
  });

  it('con una parte por lección no pone una lista de dieciséis', () => {
    montar({ partes: Array.from({ length: 16 }, (_, i) => `Lección ${i}`) });
    expect(document.querySelector('.partes')).toBeNull();
  });

  it('si una parte cuesta, ofrece repetirla o ir a la lección, que se nombra', () => {
    const { onEmpezar, onSeguir } = montar({ fase: 'otra', actual: 1 });
    expect(texto()).toContain('Parte 2 de 5');
    expect(texto()).toContain('«Tildes»');
    expect(botones()).toEqual(['Probar otra vez', 'Empezar por aquí']);
    boton('Probar otra vez').click();
    expect(onEmpezar).toHaveBeenCalledOnce();
    boton('Empezar por aquí').click();
    expect(onSeguir).toHaveBeenCalledOnce();
  });

  it('al acabar dice por dónde seguir; con todo hecho, ofrece usarlo', async () => {
    const { onSeguir } = montar({ fase: 'fin', avanza: true });
    expect(botones()).toEqual(['Ir a «Tildes»']);
    boton('Ir a «Tildes»').click();
    expect(onSeguir).toHaveBeenCalledOnce();
    await unmount(c!);

    const { onModo } = montar({ fase: 'fin', avanza: true, seguirEn: null });
    expect(botones()).toEqual(['Coger soltura', 'Repasar lo aprendido']);
    boton('Coger soltura').click();
    boton('Repasar lo aprendido').click();
    expect(onModo.mock.calls).toEqual([['fluidez'], ['continua']]);
  });

  it.each([
    ['antes', 'Tildes'], ['otra', 'Tildes'], ['fin', 'Tildes'], ['fin', null],
  ] as const)('en «%s» (%s) no hay porcentajes, velocidad ni reproches, y el foco va al título', (fase, seguirEn) => {
    montar({ fase, seguirEn });
    expect(texto()).not.toMatch(/%|ppm|por minuto|velocidad|precisi|objetivo|fall|error|mal\b/i);
    expect(document.activeElement?.id).toBe('prueba-tit');
  });

  it.each(['otra', 'fin'] as const)('en «%s» se dice si no se pudo guardar', (fase) => {
    montar({ fase, errorGuardado: true });
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('No se ha podido guardar');
  });
});
