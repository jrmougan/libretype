import { describe, it, expect, afterEach } from 'vitest';
import { flushSync, mount, unmount, type ComponentProps } from 'svelte';
import { readFileSync } from 'node:fs';
import PistaDedo from './PistaDedo.svelte';
import pistaSvelte from './PistaDedo.svelte?raw';
import manosSvelte from './Manos.svelte?raw';
import rotuloSvelte from './RotuloTecla.svelte?raw';
import { buildIndex, ES_ISO, type KeyStep } from '../keyboard/layouts';

let componente: ReturnType<typeof PistaDedo> | undefined;

afterEach(async () => {
  if (componente) await unmount(componente);
  componente = undefined;
  document.body.replaceChildren();
});

function montar(props: ComponentProps<typeof PistaDedo>) {
  componente = mount(PistaDedo, { target: document.body, props });
  flushSync();
  return document.querySelector('.pista') as HTMLElement;
}

const activos = () =>
  [...document.querySelectorAll<SVGElement>('.manos .activo')].map((d) => d.dataset.dedo).sort();

const indice = buildIndex(ES_ISO);
const paso = (ch: string, n = 0): KeyStep => indice.get(ch)![n];

describe('PistaDedo.svelte', () => {
  it('es decorativa: lo mismo ya lo anuncia la región viva de Drill', () => {
    const raiz = montar({ paso: paso('f') });
    expect(raiz.getAttribute('aria-hidden')).toBe('true');
  });

  it('pinta la teja del color del dedo que toca, con la tecla y el dedo en texto', () => {
    montar({ paso: paso('f') });
    const teja = document.querySelector<HTMLElement>('.teja')!;
    expect(teja.textContent).toBe('f');
    expect(teja.style.getPropertyValue('--dedo')).toBe('var(--finger-l-index)');
    // El color nunca va solo: el título nombra el dedo.
    expect(document.querySelector('.titulo')?.textContent).toBe('«f» con el índice izquierdo');
    expect(document.querySelector('.descripcion')).toBeNull();
  });

  it('en la tarjeta de manos resalta solo el dedo activo de los diez', () => {
    montar({ paso: paso('l') });
    const dedos = [...document.querySelectorAll<SVGElement>('.manos [data-dedo]')];
    expect(dedos.map((d) => d.dataset.dedo).sort()).toEqual([
      'l-index', 'l-middle', 'l-pinky', 'l-ring', 'l-thumb',
      'r-index', 'r-middle', 'r-pinky', 'r-ring', 'r-thumb',
    ]);
    expect(activos()).toEqual(['r-ring']);
    expect(document.querySelector('.leyenda')?.textContent).toBe('IzquierdaDerecha');
  });

  it('el dedo activo no se distingue solo por el color: lleva contorno, y más grueso', () => {
    montar({ paso: paso('l') });
    const grosor = (sel: string) => {
      const dedo = document.querySelector(sel)!;
      const d = dedo.getAttribute('d');
      const contorno = [...document.querySelectorAll('.contorno')].find((c) => c.getAttribute('d') === d)!;
      return Number(contorno.getAttribute('stroke-width')) - Number(dedo.getAttribute('stroke-width'));
    };
    expect(grosor('[data-dedo="r-ring"]')).toBeGreaterThan(1.5 * grosor('[data-dedo="l-ring"]'));
    expect(manosSvelte).toMatch(/\.senaladas \.contorno\s*\{\s*stroke:\s*var\(--fg\)/);
  });

  it('el espacio es de cualquiera de los dos pulgares; AltGr, solo del derecho', async () => {
    montar({ paso: paso(' ') });
    expect(activos()).toEqual(['l-thumb', 'r-thumb']);
    if (componente) await unmount(componente);
    document.body.replaceChildren();
    montar({ paso: paso('@') });
    expect(activos()).toEqual(['l-ring', 'r-thumb']);
  });

  it('tecla muerta: acento, flecha y la vocal que sigue en una teja discontinua', () => {
    const [acento, vocal] = indice.get('á')!;
    montar({ paso: acento, despues: vocal });
    const tejas = [...document.querySelectorAll<HTMLElement>('.teja')];
    expect(tejas.map((t) => t.textContent)).toEqual(['´', 'a']);
    expect(tejas[1].classList.contains('despues')).toBe(true);
    expect(tejas[1].style.getPropertyValue('--dedo')).toBe('var(--finger-l-pinky)');
    expect(document.querySelector('.flecha')?.textContent).toBe('→');
    expect(document.querySelector('.titulo')?.textContent).toBe('Acento con el meñique derecho');
    expect(document.querySelector('.descripcion')?.textContent)
      .toBe('Es un acento: no se verá nada hasta que pulses la a.');
    expect(pistaSvelte).toMatch(/\.teja\.despues\s*\{[^}]*border:\s*2px dashed var\(--dedo\)/);
  });

  it('el acento va agrandado en una caja sin tamaño, que no ensancha la teja', () => {
    montar({ paso: indice.get('á')![0], despues: indice.get('á')![1] });
    const acento = document.querySelector<HTMLElement>('.teja .acento')!;
    expect(Number(acento.style.getPropertyValue('--veces'))).toBeGreaterThan(3);
    expect(document.querySelectorAll('.teja .acento')).toHaveLength(1);
    expect(rotuloSvelte).toMatch(/\.acento\s*\{[^}]*width:\s*0;\s*height:\s*0;/);
  });

  it('con la composición a medias ya pide la vocal, sin flecha', () => {
    montar({ paso: paso('á', 1) });
    expect([...document.querySelectorAll('.teja')].map((t) => t.textContent)).toEqual(['a']);
    expect(document.querySelector('.flecha')).toBeNull();
  });

  it('dice qué modificador hay que mantener', async () => {
    montar({ paso: paso('A') });
    expect(document.querySelector('.titulo')?.textContent)
      .toBe('Mayús con el meñique derecho y A con el meñique izquierdo');
    // Dos tejas, cada una del color de su dedo, y los dos dedos en las manos.
    const tejas = [...document.querySelectorAll<HTMLElement>('.teja')];
    expect(tejas.map((t) => t.textContent)).toEqual(['Mayús', 'A']);
    expect(tejas.map((t) => t.style.getPropertyValue('--dedo')))
      .toEqual(['var(--finger-r-pinky)', 'var(--finger-l-pinky)']);
    expect(activos()).toEqual(['l-pinky', 'r-pinky']);
    if (componente) await unmount(componente);
    document.body.replaceChildren();
    montar({ paso: paso('@') });
    expect(document.querySelector('.titulo')?.textContent).toContain('con el pulgar derecho y «@»');
  });

  it('tras un fallo cambia la frase, no lo que ocupa', () => {
    montar({ paso: paso('a'), caracter: 'a', seguidos: 1 });
    expect(document.querySelector('.titulo')?.textContent).toBe('Aquí va la A, con el meñique izquierdo');
    // El alto es fijo también fuera de la compacta: el teclado no puede saltar.
    expect(pistaSvelte).toMatch(/\.pista:not\(\.compacta\)\s*\{\s*height:\s*calc\(4\.25rem \* var\(--ui-scale\)\)/);
  });

  it('con Bloq Mayús puesto solo habla de esa tecla', () => {
    const [acento, vocal] = indice.get('á')!;
    montar({ paso: acento, despues: vocal, bloqMayus: true });
    expect([...document.querySelectorAll('.teja')].map((t) => t.textContent)).toEqual(['Bloq Mayús']);
    expect(document.querySelector('.titulo')?.textContent)
      .toBe('Bloq Mayús está puesto: púlsala una vez para quitarla');
  });

  it('el espacio se rotula con su nombre y se asigna al pulgar', () => {
    montar({ paso: paso(' ') });
    expect(document.querySelector('.teja')?.textContent).toBe('Espacio');
    expect(document.querySelector('.titulo')?.textContent).toBe('Espacio con el pulgar');
  });

  it('al terminar la lección lo dice, sin teja', () => {
    montar({ paso: null });
    expect(document.querySelector('.teja')).toBeNull();
    expect(document.querySelector('.fin')?.textContent).toBe('Lección terminada.');
  });

  it('compacta pliega lo primero la tarjeta de manos', () => {
    const raiz = montar({ paso: paso('f'), compacta: true });
    expect(raiz.classList.contains('compacta')).toBe(true);
    expect(pistaSvelte).toMatch(/\.compacta \.manos\s*\{\s*display:\s*none/);
  });

  it('compacta es de una sola línea: una tilde o una mayúscula no cambian el alto de la fila', () => {
    // Con el texto partido en varias líneas, a 1024x640 al 200% el teclado bajaba
    // 98px con cada letra acentuada y volvía a subir con la siguiente.
    const css = pistaSvelte.slice(pistaSvelte.indexOf('<style>')).replace(/\/\*[\s\S]*?\*\//g, '');
    const regla = (selector: string) =>
      css.match(new RegExp(`${selector.replace(/[.]/g, '\\.')}\\s*\\{([^}]*)\\}`))?.[1] ?? '';
    expect(regla('.compacta .titulo')).toMatch(/white-space:\s*nowrap/);
    expect(regla('.compacta .titulo')).toMatch(/text-overflow:\s*ellipsis/);
    expect(regla('.compacta .descripcion')).toMatch(/white-space:\s*nowrap/);
    expect(regla('.compacta .textos')).toMatch(/max-height:\s*calc\(1\.2 \* var\(--text-base\)\)/);
    expect(regla('.compacta .textos')).toMatch(/overflow:\s*hidden/);

    // Lo que la descripción deja de decir a la vista lo siguen diciendo las dos
    // tejas, y el título no se va nunca.
    const [acento, vocal] = indice.get('á')!;
    montar({ paso: acento, despues: vocal, compacta: true });
    expect(document.querySelectorAll('.teja')).toHaveLength(2);
    expect(document.querySelector('.teja.despues')?.textContent).toBe('a');
    expect(document.querySelector('.titulo')?.textContent).toBe('Acento · meñique derecho');
    expect(document.querySelector('.descripcion')?.textContent).toContain('hasta que pulses la a');
  });

  it('todos los tamaños escalan con --ui-scale: nada de px sueltos en el texto', () => {
    const css = pistaSvelte.slice(pistaSvelte.indexOf('<style>'));
    for (const m of css.matchAll(/(?:^|[\s;{])(?:font-size|(?:min-)?width|height|--lado):\s*([^;]+);/gm)) {
      expect(m[1], m[0]).toMatch(/var\(--|%|^0$/);
    }
  });
});

/**
 * La letra de la teja va en `--on-finger` sobre el color del dedo. La maqueta
 * ponía blanco, y en oscuro (dedos claros) o con el amarillo del índice derecho
 * en claro no llega a 4,5:1. El token lo define tokens.css por tema; aquí se
 * mide lo que hay de verdad.
 */
describe('contraste del texto sobre la teja (--on-finger)', () => {
  const tokensCss = readFileSync('src/styles/tokens.css', 'utf8');

  it('la teja y la tecla siguiente escriben en --on-finger sobre el color del dedo', () => {
    expect(pistaSvelte).toMatch(/\.teja\s*\{[^}]*background:\s*var\(--dedo\);[^}]*color:\s*var\(--on-finger\)/);
  });

  const lum = (hex: string) => {
    const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const contraste = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  /** Valor hex de un token en el primer bloque que lo define desde `desde`. */
  function valor(nombre: string, desde: string): string | null {
    const i = tokensCss.indexOf(desde);
    if (i < 0) return null;
    const m = tokensCss.slice(i).match(new RegExp(`${nombre}:\\s*(#[0-9a-fA-F]{6});`));
    return m ? m[1] : null;
  }

  const temas = {
    claro: ':root {',
    'oscuro del sistema': '@media (prefers-color-scheme: dark)',
    'oscuro elegido': ':root[data-theme="dark"] {',
  };
  const dedos = ['l-pinky', 'l-ring', 'l-middle', 'l-index', 'thumb',
    'r-index', 'r-middle', 'r-ring', 'r-pinky'];
  // Lo define Fundamentos en tokens.css (dirección visual 1a). Mientras no
  // exista, este bloque no tiene qué medir; en cuanto exista, mide todos los
  // dedos de todos los temas.
  const definido = /--on-finger:\s*#/.test(tokensCss);

  for (const [tema, desde] of Object.entries(temas)) {
    it.skipIf(!definido)(`${tema}: --on-finger llega a 4,5:1 sobre cada dedo`, () => {
      const tinta = valor('--on-finger', desde)!;
      expect(tinta, `${tema}: falta --on-finger`).toMatch(/^#/);
      for (const d of dedos) {
        const fondo = valor(`--finger-${d}`, desde)!;
        expect(contraste(tinta, fondo), `${tema}: --on-finger sobre --finger-${d}`)
          .toBeGreaterThanOrEqual(4.5);
      }
    });
  }
});
