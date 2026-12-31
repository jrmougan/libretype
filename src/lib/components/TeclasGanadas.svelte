<script lang="ts">
  /**
   * Las teclas que se acaban de aprender, dibujadas en el color de su dedo. Es la misma
   * teja que en Inicio y en la pista: así se reconoce lo que se ha ganado.
   *
   * Con celebración saltan una a una; sin ella, o con el movimiento reducido, están
   * quietas. Las dos veces están ahí desde el principio: el salto no esconde nada ni
   * hace esperar a nadie.
   */
  import { FINGER_NAMES } from '../keyboard/layouts';
  import type { TeclaNueva } from '../lecciones/teclas-nuevas';
  import RotuloTecla from './RotuloTecla.svelte';

  interface Props {
    teclas: readonly TeclaNueva[];
    salta?: boolean;
    /** Han costado: que salgan no quiere decir que ya se sepan. */
    costaron?: boolean;
  }
  let { teclas, salta = false, costaron = false }: Props = $props();
</script>

<div class="ganadas" class:salta style:--n={teclas.length}>
  <p id="ganadas-tit">{teclas.length === 1 ? 'Tecla' : 'Teclas'} {costaron ? 'de esta lección' : 'que has aprendido'}</p>
  <ul aria-labelledby="ganadas-tit" class:muchas={teclas.length > 8}>
    {#each teclas as t, i (t.etiqueta)}
      <li>
        <span class="sr-only">{t.nombre}, </span>
        <span class="tecla" class:larga={t.etiqueta.length > 1} aria-hidden="true"
              style:--dedo="var(--finger-{t.dedo})" style:--i={i}><RotuloTecla texto={t.etiqueta} /></span>
        <span class="dedo">{t.etiqueta === 'Mayús' ? 'los dos meñiques' : FINGER_NAMES[t.dedo]}</span>
      </li>
    {/each}
  </ul>
</div>

<style>
  .ganadas { display: grid; gap: var(--space-2); }
  p { margin: 0; font-size: var(--text-sm); font-weight: 700; color: var(--fg-muted); }
  ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-1); }
  /* Las diez cifras, de cinco en cinco: ocho y dos sueltas parecería que sobran. */
  .muchas { display: grid; grid-template-columns: repeat(5, max-content); }
  li { display: grid; justify-items: center; align-content: start; gap: var(--space-1); }
  .tecla {
    display: grid;
    place-items: center;
    min-width: calc(3rem * var(--ui-scale));
    height: calc(3rem * var(--ui-scale));
    padding: 0 var(--space-3);
    background: var(--dedo);
    color: var(--on-finger);
    border-radius: var(--radius);
    font-family: var(--font-key);
    font-size: var(--text-cifra);
    font-weight: 700;
    line-height: 1;
  }
  .larga { font-size: var(--text-base); }
  /* El color no va solo: debajo de cada tecla, su dedo por el nombre. */
  .dedo {
    width: min-content;
    min-width: calc(4.25rem * var(--ui-scale));
    text-align: center;
    font-size: var(--text-xs);
    line-height: 1.2;
    color: var(--fg-muted);
  }

  /* Con la letra grande no caben los nombres: se quedan para el lector de pantalla y la
     tecla se identifica por su letra. */
  :global(.compacta) .ganadas { gap: var(--space-1); }
  :global(.compacta) ul { display: flex; gap: var(--space-2); }
  :global(.compacta) .tecla { --ajuste-acento: 0.8; min-width: calc(2rem * var(--ui-scale)); height: calc(2rem * var(--ui-scale)); padding: 0 var(--space-2); }
  :global(.compacta) .dedo {
    position: absolute; width: 1px; min-width: 0; height: 1px;
    overflow: hidden; clip-path: inset(50%);
  }

  .salta .tecla {
    animation: saltar var(--celebra-salto) var(--ease) 1;
    animation-delay: calc(min(110ms, var(--celebra-reparto) / var(--n)) * var(--i));
  }
  @keyframes saltar {
    40% { transform: translateY(-22%) scale(1.14); }
    75% { transform: translateY(6%) scale(0.97); }
  }
  @media (prefers-reduced-motion: reduce) { .salta .tecla { animation: none; } }
  :global(:root[data-motion="reducido"]) .salta .tecla,
  :global(:root[data-motion="reduced"]) .salta .tecla { animation: none; }
  @media (forced-colors: active) {
    .tecla { border: 1px solid CanvasText; background: Canvas; color: CanvasText; }
  }
</style>
