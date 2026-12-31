import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../keyboard/layouts';
import type { Sesion } from '../storage/progreso';
import { catalogo, crearCatalogo } from './catalogo';
import { ejercicioDe } from './ejercicio';
import {
  bigramasDisponibles, explicacionFluidez, generarTanda, palabrasDisponibles, ritmoReferencia, valorarTanda,
} from './fluidez';
import { cuentaParaDominio, cuentaParaMarcaGlobal, ID_FLUIDEZ, IDS_RESERVADOS, tieneMarcaPropia } from './ids';
import { caracteresEscribibles } from './texto';
import type { Curso, Lesson } from './tipos';

/** Generador reproducible para no depender del azar en los tests. */
function semilla(n: number): () => number {
  let x = n;
  return () => ((x = (x * 1103515245 + 12345) % 2147483648) / 2147483648);
}

const tanda = (leccion: string, ppm: number, pctAcierto: number, dia: number): Sesion => ({
  leccion, ppm, pctAcierto, aciertos: 1, escritos: 100, ms: 60000,
  terminadaEn: `2026-09-${String(dia).padStart(2, '0')}T10:00:00Z`,
});

const ultima = catalogo.principal.lecciones.at(-1)!.id;

describe('tandas de fluidez', () => {
  it('con la primera lección ya hay variedad, y nunca dos palabras iguales seguidas', () => {
    for (const leccion of catalogo.principal.lecciones) {
      for (let n = 1; n <= 20; n++) {
        const palabras = generarTanda(leccion.id, 25, semilla(n)).split(' ');
        expect(palabras).toHaveLength(25);
        expect(new Set(palabras).size, leccion.id).toBeGreaterThanOrEqual(6);
        expect(palabras.some((p, i) => p === palabras[i - 1]), leccion.id).toBe(false);
      }
    }
  });

  it('el banco de cada curso es escribible con cualquier distribución y no repite palabras', () => {
    for (const curso of catalogo.cursos) {
      const frecuentes = curso.frecuentes ?? [];
      expect(new Set(frecuentes).size).toBe(frecuentes.length);
      for (const layout of LAYOUTS) {
        const permitidos = caracteresEscribibles(layout);
        for (const p of frecuentes) for (const c of p) expect(permitidos.has(c), `${p}: ${c}`).toBe(true);
      }
    }
  });

  it('nunca usa teclas sin enseñar, en ningún punto de ningún curso', () => {
    for (const l of catalogo.lecciones) {
      const permitidas = catalogo.alfabetoHasta(l.id);
      for (let s = 1; s <= 5; s++) {
        const texto = generarTanda(l.id, 20, semilla(s * 31));
        expect(texto.length, l.id).toBeGreaterThan(0);
        for (const c of texto) if (c !== ' ') expect(permitidas.has(c), `${l.id}: «${c}»`).toBe(true);
      }
    }
  });

  it('da exactamente las palabras pedidas, para respetar la longitud elegida', () => {
    for (const n of [10, 20, 40]) expect(generarTanda('oclusivas', n, semilla(n)).split(' ')).toHaveLength(n);
  });

  it('las palabras más frecuentes salen más que las raras', () => {
    const texto = generarTanda(ultima, 2000, semilla(7)).split(' ');
    const cuenta = (p: string) => texto.filter((w) => w === p).length;
    expect(cuenta('de')).toBeGreaterThan(cuenta('menos'));
  });

  it('encadena trenes de palabras que comparten un bigrama frecuente', () => {
    const trenes = bigramasDisponibles(ultima);
    expect(trenes.size).toBeGreaterThan(5);
    const palabras = generarTanda(ultima, 20, semilla(3)).split(' ');
    const tren = palabras.slice(5, 8);
    const comun = [...trenes.keys()].some((b) => tren.every((p) => p.includes(b)));
    expect(comun, tren.join(' ')).toBe(true);
  });

  it('al principio del temario sigue saliendo algo escribible', () => {
    expect(palabrasDisponibles(catalogo.primera.id).length).toBeGreaterThan(0);
    expect(generarTanda(catalogo.primera.id, 10, semilla(1)).split(' ')).toHaveLength(10);
  });

  it('un curso sin banco de frecuentes usa su vocabulario, sin trenes', () => {
    const leccion = (id: string, nuevas: string, text: string): Lesson => ({
      id, title: id, focus: 'x', nuevas, cobertura: 10, text,
    });
    const curso: Curso = {
      id: 'mini', titulo: 'Mini', idioma: 'x',
      lecciones: [leccion('m1', 'sal', 'sala sal las ala alas sala sal las ala alas')],
    };
    const mini = crearCatalogo([curso]);
    expect(bigramasDisponibles('m1', mini).size).toBe(0);
    const texto = generarTanda('m1', 12, semilla(2), mini).split(' ');
    expect(texto).toHaveLength(12);
    for (const p of texto) expect(['sala', 'sal', 'las', 'ala', 'alas']).toContain(p);
  });
});

describe('meta contra el propio ritmo, nunca a costa de la precisión', () => {
  it('el ritmo de referencia es la mediana de las últimas tandas limpias', () => {
    const ss = [
      tanda(ID_FLUIDEZ, 10, 95, 1), tanda(ID_FLUIDEZ, 20, 95, 2), tanda(ID_FLUIDEZ, 14, 95, 3),
      // Rápida pero sucia: no cuenta.
      tanda(ID_FLUIDEZ, 60, 70, 4),
      // Otra lección: tampoco.
      tanda('reposo', 50, 99, 5),
    ];
    expect(ritmoReferencia(ss)).toBe(14);
    expect(ritmoReferencia([])).toBeNull();
  });

  it('solo mira las últimas tandas: el ritmo de hace meses no es la meta de hoy', () => {
    const viejas = [1, 2, 3, 4, 5].map((d) => tanda(ID_FLUIDEZ, 5, 95, d));
    const nuevas = [6, 7, 8, 9, 10].map((d) => tanda(ID_FLUIDEZ, 25, 95, d));
    expect(ritmoReferencia([...nuevas, ...viejas])).toBe(25);
  });

  it('con muchos fallos pide precisión, sin cifras ni reproches, aunque fuera rápido', () => {
    const texto = valorarTanda(80, 70, 20);
    expect(texto).not.toMatch(/\d/);
    expect(texto).toMatch(/despacio/);
    expect(texto.toLowerCase().split(/[^\p{L}]+/u)).not.toEqual(expect.arrayContaining(['mal']));
    expect(texto).not.toMatch(/error|fallo|nunca/i);
  });

  it('compara contra el ritmo propio, en las dos direcciones sin reprender', () => {
    expect(valorarTanda(22, 96, 20)).toContain('Por encima de tu ritmo habitual');
    expect(valorarTanda(15, 96, 20)).toContain('Sin prisa');
    expect(valorarTanda(15, 96, null)).toContain('tu ritmo de hoy');
  });

  it('igualar el ritmo no es superarlo', () => {
    expect(valorarTanda(20, 95, 20))
      .toBe('Has igualado tu ritmo habitual (20 palabras por minuto) y sin perder precisión.');
    expect(valorarTanda(21, 95, 20)).toContain('Por encima de tu ritmo habitual');
    expect(valorarTanda(19, 95, 20)).toBe('Tu ritmo habitual aquí es de 20 palabras por minuto; hoy, 19. ' +
      'Sin prisa: la soltura llega con la práctica.');
  });

  it('la explicación nunca da una meta fija de velocidad', () => {
    expect(explicacionFluidez(null)).not.toMatch(/\d/);
    expect(explicacionFluidez(18)).toContain('sin perder precisión');
  });
});

describe('la fluidez como un ejercicio más', () => {
  it('es un tipo de selección: mismo Drill, su propio identificador de sesión', () => {
    const e = ejercicioDe({ tipo: 'fluidez', texto: 'de la que', intento: 3, referencia: 18 }, []);
    expect(e.idSesion).toBe(ID_FLUIDEZ);
    expect(e.titulo).toBe('Coger soltura');
    expect(e.texto).toBe('de la que');
    expect(e.clave).toBe('fluidez:3');
    expect(e.explicacion).toBe(explicacionFluidez(18));
  });

  it('alimenta el dominio, pero no fija marcas: sus textos no se comparan con los demás', () => {
    expect(cuentaParaDominio(ID_FLUIDEZ)).toBe(true);
    expect(cuentaParaMarcaGlobal(ID_FLUIDEZ)).toBe(false);
    expect(tieneMarcaPropia(ID_FLUIDEZ)).toBe(false);
    expect(IDS_RESERVADOS.has(ID_FLUIDEZ)).toBe(true);
  });
});
