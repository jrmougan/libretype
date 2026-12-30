import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushSync, mount, unmount } from 'svelte';
import { Descanso } from '../descanso.svelte';
import RecordatorioPausa from './RecordatorioPausa.svelte';

describe('cuándo toca descansar', () => {
  let dejar: () => void = () => {};
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { dejar(); vi.useRealTimers(); });

  function contar(minutos: number, practicando = true): Descanso {
    const d = new Descanso();
    dejar = d.contar(() => practicando, () => minutos, 1000);
    return d;
  }

  it('toca al llegar a los minutos elegidos', () => {
    const d = contar(15);
    vi.advanceTimersByTime(15 * 60000 - 1000);
    expect(d.toca(15)).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(d.toca(15)).toBe(true);
  });

  it('no cuenta el tiempo sin practicar', () => {
    const d = contar(15, false);
    vi.advanceTimersByTime(60 * 60000);
    expect(d.toca(15)).toBe(false);
  });

  it('con 0 minutos no toca nunca', () => {
    const d = contar(0);
    vi.advanceTimersByTime(120 * 60000);
    expect(d.toca(0)).toBe(false);
  });

  it('una vez dicho, la cuenta empieza de nuevo', () => {
    const d = contar(15);
    vi.advanceTimersByTime(20 * 60000);
    d.empezar();
    expect(d.toca(15)).toBe(false);
    vi.advanceTimersByTime(15 * 60000 - 1000);
    expect(d.toca(15)).toBe(false);
    vi.advanceTimersByTime(1000);
    expect(d.toca(15)).toBe(true);
  });
});

describe('RecordatorioPausa.svelte', () => {
  it('es una frase: ni botón, ni diálogo, ni cuánto tiempo se lleva', async () => {
    const c = mount(RecordatorioPausa, { target: document.body, props: { id: 'x' } });
    flushSync();
    const aviso = document.querySelector('.recordatorio')!;
    expect(aviso.textContent).toContain('descansar');
    expect(aviso.textContent).not.toMatch(/\d/);
    expect(aviso.querySelector('button, dialog')).toBeNull();
    // Va dentro de la región viva del resultado o descrito por la tarjeta: no abre otra.
    expect(aviso.hasAttribute('role')).toBe(false);
    await unmount(c);
  });
});
