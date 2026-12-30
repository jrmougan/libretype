import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PASOS } from './leccion-cero';
import {
  cargarRecuerdos, MAX_TEXTO_RECORDADO, normalizarRecuerdos, olvidarPerfil, olvidarPractica, recordar, SIN_RECUERDOS,
} from './recuerdos';

beforeEach(() => localStorage.clear());
afterEach(() => vi.restoreAllMocks());

describe('recuerdos por perfil', () => {
  it('lo de uno no se ve desde otro', () => {
    recordar(1, { textoPropio: 'querida Ana' });
    recordar(2, { cero: 'hecha' });
    expect(cargarRecuerdos(1)).toEqual({ ...SIN_RECUERDOS, textoPropio: 'querida Ana' });
    expect(cargarRecuerdos(2)).toEqual({ ...SIN_RECUERDOS, cero: 'hecha' });
  });

  it('recordar una cosa no pisa las demás', () => {
    recordar(1, { paso: 2 });
    recordar(1, { textoPropio: 'hola' });
    expect(cargarRecuerdos(1)).toEqual({ cero: null, paso: 2, textoPropio: 'hola' });
  });

  it('borrar el progreso se lleva el texto, pero no devuelve a la lección cero', () => {
    recordar(1, { cero: 'hecha', textoPropio: 'hola' });
    expect(olvidarPractica(1)).toEqual({ cero: 'hecha', paso: 0, textoPropio: '' });
    expect(cargarRecuerdos(1).textoPropio).toBe('');
  });

  it('borrar el perfil no deja nada suyo ni toca lo de los demás', () => {
    recordar(1, { cero: 'saltada' });
    recordar(2, { textoPropio: 'hola' });
    olvidarPerfil(2);
    expect(cargarRecuerdos(2)).toEqual(SIN_RECUERDOS);
    expect(Object.keys(localStorage)).toEqual(['libretype.recuerdos.1']);
  });

  it.each([
    ['nada', null], ['una lista', [1]], ['un texto', 'x'],
    ['valores imposibles', { cero: 'sí', paso: 1.5, textoPropio: 3 }],
    ['un paso que no existe', { paso: PASOS.length }], ['un paso negativo', { paso: -1 }],
  ])('%s cae a lo de por defecto', (_n, crudo) => {
    expect(normalizarRecuerdos(crudo)).toEqual(SIN_RECUERDOS);
  });

  it('un JSON roto o un disco que falla no impiden seguir', () => {
    localStorage.setItem('libretype.recuerdos.1', '{');
    expect(cargarRecuerdos(1)).toEqual(SIN_RECUERDOS);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('lleno'); });
    expect(recordar(1, { cero: 'hecha' }).cero).toBe('hecha');
  });

  it('un texto enorme se recorta', () => {
    expect(recordar(1, { textoPropio: 'a'.repeat(MAX_TEXTO_RECORDADO + 5) }).textoPropio).toHaveLength(MAX_TEXTO_RECORDADO);
  });
});
