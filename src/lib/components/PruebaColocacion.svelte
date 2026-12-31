<script lang="ts">
  /**
   * Las tarjetas de «Busca tu punto de partida»: antes de empezar, cuando una parte
   * cuesta y al acabar. Las partes las pinta el `<Drill>` de siempre, en `App`. Ver
   * `lecciones/colocacion.ts`.
   *
   * No muestra puntuación ni el umbral: dice desde dónde seguir y nada más; nunca qué
   * ha fallado ni cuánto.
   */
  import { onMount } from 'svelte';
  import { nombreModo, type Modo } from '../lecciones/modos';
  import Icono from './Icono.svelte';

  interface Props {
    fase: 'antes' | 'otra' | 'fin';
    /** Los nombres de las partes, en orden. */
    partes: readonly string[];
    /** Índice de la parte por la que se va. Las anteriores ya están superadas. */
    actual: number;
    /** Se ha superado alguna parte en esta prueba. */
    avanza: boolean;
    /** Título de la lección por la que seguir, o `null` si no queda ninguna nueva. */
    seguirEn: string | null;
    /** Alguna parte no se ha podido guardar. */
    errorGuardado?: boolean;
    /** Empezar, o repetir la parte que ha costado. */
    onEmpezar: () => void;
    /** A la lección indicada, con la prueba hecha o sin ella. */
    onSeguir: () => void;
    onModo: (modo: Modo) => void;
  }

  let {
    fase, partes, actual, avanza, seguirEn, errorGuardado = false, onEmpezar, onSeguir, onModo,
  }: Props = $props();

  /** Un curso sin partes propias tiene una por lección, y la lista no orientaría a nadie. */
  const MAX_LISTA = 6;
  const donde = $derived(`Parte ${actual + 1} de ${partes.length}`);

  let titulo = $state<HTMLHeadingElement | null>(null);
  // Al título y no al botón: quien acaba de teclear va lanzado, y un espacio de más
  // pulsaría lo que no ha leído. Además, así el lector de pantalla dice dónde se está.
  onMount(() => titulo?.focus());
</script>

<section class="prueba" aria-labelledby="prueba-tit">
  {#if fase === 'antes'}
    <p class="antetitulo">{actual > 0 ? `Empiezas por la parte ${actual + 1} de ${partes.length}` : 'Si ya escribes algo'}</p>
    <h2 id="prueba-tit" tabindex="-1" bind:this={titulo}>Busca tu punto de partida</h2>
    <p>
      Escribe unas frases cortas, sin prisa. Si una parte te sale bien, sus lecciones
      quedan superadas y pasas a la siguiente.
    </p>
    {#if partes.length <= MAX_LISTA}
      <ol class="partes">
        {#each partes as nombre, i (nombre)}
          <li class={{ hecha: i < actual }} aria-current={i === actual ? 'step' : undefined}>
            <span class="marca" aria-hidden="true">{#if i < actual}<Icono nombre="hecho" />{:else}{i + 1}{/if}</span>
            <span>{nombre}{#if i < actual}<span class="sr-only">, superada</span>{/if}</span>
          </li>
        {/each}
      </ol>
    {/if}
    <p>Cuando algo cueste, te diremos por qué lección seguir. Lo que ya tienes abierto no se cierra.</p>
    <div class="botones">
      <button class="primario" onclick={onEmpezar}>Empezar la prueba</button>
      <button onclick={onSeguir}>Prefiero las lecciones</button>
    </div>
  {:else if fase === 'otra'}
    <p class="antetitulo">{donde} · {partes[actual]}</p>
    <h2 id="prueba-tit" tabindex="-1" bind:this={titulo}>Puede que este sea tu punto de partida</h2>
    <p>
      La lección «{seguirEn}» enseña paso a paso lo que viene en esta parte. Si crees que
      ha sido un despiste, prueba otra vez con calma.
    </p>
    {@render avisoGuardado()}
    <div class="botones">
      <button class="primario" onclick={onEmpezar}>Probar otra vez</button>
      <button onclick={onSeguir}>Empezar por aquí</button>
    </div>
  {:else if seguirEn === null}
    <h2 id="prueba-tit" tabindex="-1" bind:this={titulo}>Ya conoces todo el teclado</h2>
    <p>
      Todas las lecciones quedan superadas. Ahora lo que toca es usarlo: coge soltura con
      las palabras de cada día o repasa lo aprendido.
    </p>
    {@render avisoGuardado()}
    <div class="botones">
      <button class="primario" onclick={() => onModo('fluidez')}>{nombreModo('fluidez')}</button>
      <button onclick={() => onModo('continua')}>{nombreModo('continua')}</button>
    </div>
  {:else}
    <h2 id="prueba-tit" tabindex="-1" bind:this={titulo}>Ya tienes tu punto de partida</h2>
    <p>
      {#if avanza}
        Sigue por «{seguirEn}», que es donde empieza lo nuevo para ti. Las lecciones de
        antes ya están superadas, y puedes repasarlas cuando quieras.
      {:else}
        Lo mejor es seguir por «{seguirEn}»: así no te saltas nada de lo que viene después.
      {/if}
    </p>
    {@render avisoGuardado()}
    <div class="botones">
      <button class="primario" onclick={onSeguir}>Ir a «{seguirEn}»</button>
    </div>
  {/if}
</section>

{#snippet avisoGuardado()}
  {#if errorGuardado}
    <p class="aviso" role="alert">
      No se ha podido guardar todo el resultado de la prueba. Lo que se ha abierto
      puede volver a cerrarse cuando cierres la aplicación.
    </p>
  {/if}
{/snippet}

<style>
  /* Una tarjeta centrada, como las demás pantallas de entrada. `safe`: si no cabe,
     centrar dejaría la parte de arriba donde no se puede llegar. */
  .prueba {
    align-self: safe center;
    justify-self: center;
    width: min(72ch, 100%);
    display: grid;
    gap: var(--space-3);
    padding: var(--space-6);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-panel);
  }
  h2 { margin: 0; font-size: var(--text-2xl); line-height: 1.2; }
  p { margin: 0; font-size: var(--text-md); line-height: 1.6; }
  .partes { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
  .partes li { display: flex; align-items: center; gap: var(--space-3); font-size: var(--text-md); }
  .partes li.hecha { color: var(--fg-muted); }
  .partes li[aria-current] { font-weight: 700; }
  .marca {
    display: inline-grid;
    place-items: center;
    flex: none;
    width: 1.75em;
    height: 1.75em;
    border: 1px solid var(--border);
    border-radius: 50%;
    background: var(--surface-sunken);
    font-variant-numeric: tabular-nums;
  }
  [aria-current] .marca { border: 2px solid var(--accent); }
  .aviso { border-left: 4px solid var(--border-strong); padding-left: var(--space-3); }
  .botones { display: flex; gap: var(--space-3); flex-wrap: wrap; margin-top: var(--space-2); }
  /* Con la letra grande la tarjeta no puede gastar media pantalla en aire. */
  :global(.app.compacta) .prueba { padding: var(--space-4); gap: var(--space-2); }
  /* La lista orienta, pero lo que no puede quedar fuera de la vista son los botones. */
  :global(.app.compacta) .partes { display: none; }
  :global(.app.compacta) .prueba h2 { font-size: var(--text-xl); }
  :global(.app.compacta) .prueba p { font-size: var(--text-base); line-height: 1.4; }
</style>
