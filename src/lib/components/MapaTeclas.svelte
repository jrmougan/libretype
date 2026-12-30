<script lang="ts">
  /**
   * El teclado como mapa de lo que se lleva aprendido: cada tecla practicada va con
   * la marca de su grupo, y debajo la leyenda dice qué es cada marca y cuántas hay.
   *
   * El color es lo último que distingue los grupos: la marca tiene forma propia
   * (✓, puntos suspensivos, flecha de repetir) y las que conviene repasar llevan además el
   * contorno doble. Sin ninguna practicada es el mismo teclado, sin colorear.
   *
   * Para el lector de pantalla el dibujo es una imagen con el resumen, y qué teclas
   * hay en cada grupo se lee en la leyenda.
   */
  import type { EstadoTecla } from '../keyboard/dominio';
  import type { KeyDef, Layout } from '../keyboard/layouts';
  import { nombreTecla } from '../fallos';
  import { grupoDeTecla, type GrupoTecla } from '../refuerzo';

  interface Props {
    layout: Layout;
    teclas: ReadonlyMap<string, EstadoTecla>;
  }

  let { layout, teclas }: Props = $props();

  const U = 62;
  const GAP = 5;
  const ancho = (k: KeyDef): number => (k.width ?? 1) * (U + GAP) - GAP;

  const GRUPOS: readonly { id: GrupoTecla; nombre: string }[] = [
    { id: 'soltura', nombre: 'Te salen con soltura' },
    { id: 'camino', nombre: 'En camino' },
    { id: 'repasar', nombre: 'Conviene repasar' },
  ];
  /** Trazos sobre una caja de 16. */
  const MARCAS: Record<GrupoTecla, string> = {
    soltura: 'M2.5 8.5 6.5 12.5 13.5 4',
    camino: 'M3 8h.01M8 8h.01M13 8h.01',
    repasar: 'M13 8a5 5 0 1 1-1.6-3.7M13.5 1.5v3.5H10',
  };

  const puestas = $derived(layout.rows.flatMap((fila, y) => {
    let x = 0;
    return fila.map((k) => {
      const tecla = { k, x, y: y * (U + GAP), w: ancho(k), grupo: grupoDeTecla(teclas.get(k.code)) };
      x += tecla.w + GAP;
      return tecla;
    });
  }));
  const W = $derived(Math.max(...puestas.map((t) => t.x + t.w)));
  const H = $derived(layout.rows.length * (U + GAP) - GAP);

  const grupos = $derived(GRUPOS.map((g) => ({
    ...g, teclas: puestas.filter((t) => t.grupo === g.id).map((t) => nombreTecla(t.k.code, layout)),
  })));
  const hay = $derived(grupos.some((g) => g.teclas.length > 0));
  const etiqueta = $derived(hay
    ? `Mapa del teclado. ${grupos.map((g) => `${g.nombre}: ${g.teclas.length}`).join('. ')}.`
    : 'Mapa del teclado, todavía sin ninguna tecla practicada.');
</script>

<figure class="mapa">
  <svg viewBox="-3 -3 {W + 6} {H + 6}" role="img" aria-label={etiqueta}>
    {#each puestas as { k, x, y, w, grupo } (k.code)}
      <g data-code={k.code} data-grupo={grupo} class="tecla {grupo ?? 'nada'}">
        <rect class="cap" {x} {y} width={w} height={U} rx="9" />
        {#if grupo === 'repasar'}
          <rect class="dentro" x={x + 5} y={y + 5} width={w - 10} height={U - 10} rx="5" />
        {/if}
        {#if k.base?.trim()}<text x={x + 12} y={y + U - 14}>{k.base.toUpperCase()}</text>{/if}
        {#if grupo}
          <svg x={x + w - 29} y={y + 9} width="20" height="20" viewBox="0 0 16 16"><path class="marca {grupo}" d={MARCAS[grupo]} /></svg>
        {/if}
      </g>
    {/each}
  </svg>
  {#if hay}
    <figcaption>
      <ul>
        {#each grupos as g (g.id)}
          <li data-grupo={g.id}>
            <span class="muestra {g.id}" aria-hidden="true">
              <svg viewBox="0 0 16 16"><path class="marca {g.id}" d={MARCAS[g.id]} /></svg>
            </span>
            <span>{g.nombre}: <strong>{g.teclas.length}</strong>{#if g.teclas.length > 0}<span class="sr-only">. {g.teclas.join(', ')}</span>{/if}</span>
          </li>
        {/each}
      </ul>
    </figcaption>
  {/if}
</figure>

<style>
  .mapa { margin: 0; display: grid; gap: var(--space-3); min-width: 0; }
  .mapa > svg {
    display: block;
    width: 100%;
    height: auto;
    max-height: calc(17rem * var(--ui-scale));
  }

  /* Sin practicar: hundida y con la letra atenuada. Ahí no hay nada que decir. */
  .cap { fill: var(--surface-sunken); stroke: var(--border); stroke-width: 1.5; }
  text { font-family: var(--font-key); font-size: 25px; font-weight: 500; fill: var(--fg-muted); }
  .soltura text, .camino text, .repasar text { font-weight: 700; fill: var(--fg); }

  .soltura .cap { fill: var(--ok-bg); stroke: var(--ok); stroke-width: 2; }
  .camino .cap { fill: var(--surface); stroke: var(--border-strong); stroke-width: 2; }
  .repasar .cap { fill: var(--pending-bg); stroke: var(--pending); stroke-width: 2.5; }
  .dentro { fill: none; stroke: var(--pending); stroke-width: 1.5; }

  .marca { fill: none; stroke-width: 2.25; stroke-linecap: round; stroke-linejoin: round; }
  .marca.soltura { stroke: var(--ok); }
  .marca.camino { stroke: var(--fg-muted); stroke-width: 3; }
  .marca.repasar { stroke: var(--pending); }

  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-6); }
  li { display: flex; align-items: center; gap: var(--space-2); }
  strong { font-variant-numeric: tabular-nums; }
  .muestra {
    flex: none;
    display: grid;
    place-items: center;
    width: 1.75em;
    height: 1.75em;
    border-radius: var(--radius-sm);
    border: 2px solid var(--border-strong);
  }
  .muestra svg { width: 1.1em; height: 1.1em; }
  .muestra.soltura { background: var(--ok-bg); border-color: var(--ok); }
  .muestra.repasar { background: var(--pending-bg); border: 4px double var(--pending); }
</style>
