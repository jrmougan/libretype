<script lang="ts">
  /**
   * Una persona sentada ante el teclado, de perfil. De línea y sin rasgos a propósito:
   * no tiene edad ni aspecto, porque quien la mira tiene que poder ser ella.
   *
   * Es decorativa: cada parte señalada lleva el número de la frase que la explica.
   */
  import type { ParteCuerpo } from '../leccion-cero';

  interface Props {
    /** Las partes que se señalan, en el orden de sus números. */
    marcas?: readonly ParteCuerpo[];
    /** La línea de los ojos a la pantalla. */
    mirada?: boolean;
  }
  let { marcas = [], mirada = false }: Props = $props();

  /** Dónde va el número y hasta dónde llega su línea. */
  const SITIOS: Record<ParteCuerpo, { x: number; y: number; hasta: [number, number] }> = {
    espalda: { x: 32, y: 128, hasta: [82, 142] },
    pies: { x: 306, y: 286, hasta: [262, 306] },
    pantalla: { x: 420, y: 62, hasta: [382, 84] },
    codos: { x: 208, y: 122, hasta: [166, 172] },
    munecas: { x: 286, y: 128, hasta: [252, 172] },
  };
  const tiene = (p: ParteCuerpo): boolean => marcas.includes(p);
</script>

<svg class="postura" viewBox="8 8 440 330" aria-hidden="true">
  <!-- El suelo, la mesa y la silla. -->
  <path class="linea" d="M 20 326 H 436" />
  <path class="linea" d="M 398 206 V 326" />
  <path class="mueble" d="M 226 202 H 424" />
  <path class="linea" d="M 142 254 V 306 M 104 322 L 142 304 L 180 322" />
  <path class="mueble" d="M 96 250 H 190" />
  <path class={['mueble', { senalada: tiene('espalda') }]} d="M 92 238 Q 78 180 88 112" />

  <!-- La pantalla, de perfil, y el teclado. -->
  <path class="linea" d="M 384 110 L 396 150 V 196 M 372 196 H 416" />
  <path class={['mueble', { senalada: tiene('pantalla') || mirada }]} d="M 368 48 L 380 146" />
  <path class="tecla" d="M 256 192 H 322" />

  <!-- La persona: primero las piernas, luego el tronco, y el brazo encima. -->
  {#snippet miembro(d: string, clase: string, ancho: number)}
    <path class="borde" {d} stroke-width={ancho + 7} />
    <path class={clase} {d} stroke-width={ancho} />
  {/snippet}
  {@render miembro('M 128 228 L 232 232 L 236 300', 'pierna', 25)}
  {@render miembro('M 236 312 H 262', 'pie', 14)}
  {#if tiene('pies')}<path class="senal" d="M 224 326 H 276" />{/if}
  {@render miembro('M 146 84 V 100', 'piel', 18)}
  {@render miembro('M 142 122 Q 124 170 128 222', 'ropa', 42)}
  <circle class="borde-cabeza" cx="152" cy="56" r="29" />
  {@render miembro('M 146 124 L 150 184 L 226 184', 'manga', 19)}
  {@render miembro('M 232 184 L 262 183', 'piel', 13)}

  {#if tiene('espalda')}<path class="senal" d="M 101 128 Q 93 176 101 226" />{/if}
  {#if tiene('codos')}<path class="senal" d="M 150 150 V 184 H 184" />{/if}
  {#if tiene('munecas')}<path class="senal" d="M 208 184 L 262 183" />{/if}

  {#if mirada}
    <circle class="ojo" cx="170" cy="52" r="4.5" />
    <path class="mirada" d="M 188 55 L 348 88" />
    <path class="senal" d="M 334 73 L 352 89 L 330 97" />
  {/if}

  {#each marcas as m, n (m)}
    <path class="guia" d="M {SITIOS[m].x} {SITIOS[m].y} L {SITIOS[m].hasta.join(' ')}" />
    <circle class="numero" cx={SITIOS[m].x} cy={SITIOS[m].y} r="18" />
    <text x={SITIOS[m].x} y={SITIOS[m].y + 8}>{n + 1}</text>
  {/each}
</svg>

<style>
  .postura { display: block; width: 100%; height: 100%; min-height: 0; }
  path, circle { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .linea { stroke: var(--border-strong); stroke-width: 5; }
  .mueble { stroke: var(--border-strong); stroke-width: 9; }
  .tecla { stroke: var(--fg); stroke-width: 7; }
  .borde { stroke: var(--fg); }
  .borde-cabeza { fill: var(--surface); stroke: var(--fg); stroke-width: 3.5; }
  .piel { stroke: var(--surface); }
  .ropa, .manga { stroke: var(--accent-soft); }
  .pierna { stroke: var(--surface-sunken); }
  .pie { stroke: var(--fg); }
  .senalada { stroke: var(--accent); }
  .senal { stroke: var(--accent); stroke-width: 7; }
  .guia { stroke: var(--accent); stroke-width: 2.5; }
  .mirada { stroke: var(--accent); stroke-width: 5; stroke-dasharray: 2 13; }
  .ojo { fill: var(--fg); }
  .numero { fill: var(--accent); }
  text { fill: var(--accent-fg); font-family: var(--font-key); font-size: 24px; font-weight: 700; text-anchor: middle; }

  /* Con dos colores, el número y las líneas van en Highlight; aquí es SVG y no lleva
     la placa que deja sin texto los fondos del HTML (ver tokens.css). */
  @media (forced-colors: active) {
    .postura { --accent: Highlight; --accent-fg: HighlightText; }
  }
</style>
