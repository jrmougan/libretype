import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { flushSync, mount, unmount } from 'svelte';
import Marca from './Marca.svelte';

let componente: ReturnType<typeof Marca> | undefined;

afterEach(async () => {
  if (componente) await unmount(componente);
  componente = undefined;
  document.body.replaceChildren();
});

function montar(props: { tamano?: number; titulo?: string } = {}): SVGSVGElement {
  componente = mount(Marca, { target: document.body, props });
  flushSync();
  return document.querySelector('svg')!;
}

describe('Marca.svelte', () => {
  it('es decorativa por defecto: el nombre ya va escrito al lado', () => {
    const svg = montar();
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.hasAttribute('role')).toBe(false);
    expect(svg.hasAttribute('aria-label')).toBe(false);
  });

  it('con título es una imagen con nombre', () => {
    const svg = montar({ titulo: 'LibreType' });
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('LibreType');
    expect(svg.hasAttribute('aria-hidden')).toBe(false);
  });

  it('el tamaño se pide en rem y crece con --ui-scale', () => {
    expect(montar({ tamano: 3 }).style.getPropertyValue('--marca-tamano')).toBe('3rem');
    const fuente = readFileSync('src/lib/components/Marca.svelte', 'utf8');
    expect(fuente).toContain('height: calc(var(--marca-tamano) * var(--ui-scale))');
    expect(fuente, 'los colores salen de los tokens').not.toMatch(/#[0-9a-f]{3,8}\b/i);
  });
});

describe('los ficheros de la marca', () => {
  const claro = readFileSync('src/styles/tokens.css', 'utf8').match(/:root \{([\s\S]*?)\n\}/)![1];
  const token = (nombre: string): string => claro.match(new RegExp(`--${nombre}: (#[0-9a-f]{6});`))![1];

  it.each(['icono.svg', 'icono-pequeno.svg'])('%s lleva los colores del tema claro', (fichero) => {
    const svg = readFileSync(`empaquetado/marca/${fichero}`, 'utf8');
    for (const nombre of ['bg', 'accent', 'accent-deep']) expect(svg, nombre).toContain(token(nombre));
  });

  it('el favicon es la versión pequeña', () => {
    expect(readFileSync('public/favicon.svg', 'utf8')).toBe(readFileSync('empaquetado/marca/icono-pequeno.svg', 'utf8'));
  });

  it('los iconos del instalador existen y miden lo que dice su nombre', () => {
    const { bundle } = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')) as { bundle: { icon: string[] } };
    // `readFileSync` lanza si falta alguno.
    const firmas = bundle.icon.map((ruta) => [ruta, readFileSync(`src-tauri/${ruta}`, 'latin1').slice(0, 4)]);
    for (const [ruta, firma] of firmas) {
      const esperada = ruta.endsWith('.ico') ? '\0\0\x01\0' : ruta.endsWith('.icns') ? 'icns' : '\x89PNG';
      expect(firma, ruta).toBe(esperada);
    }

    // Solo interesan los nombres: el glob no llega a cargar ninguna imagen.
    const conTamano = Object.keys(import.meta.glob('/src-tauri/icons/*.png'))
      .flatMap((ruta) => {
        const m = ruta.match(/(\d+)x\1(@2x)?/);
        return m ? [{ ruta: ruta.slice(1), lado: Number(m[1]) * (m[2] ? 2 : 1) }] : [];
      });
    expect(conTamano.length).toBeGreaterThanOrEqual(3);
    for (const { ruta, lado } of conTamano) {
      const png = readFileSync(ruta, 'latin1');
      const entero = (i: number): number =>
        [0, 1, 2, 3].reduce((n, k) => n * 256 + png.charCodeAt(i + k), 0);
      expect([entero(16), entero(20)], ruta).toEqual([lado, lado]);
    }
  });
});
