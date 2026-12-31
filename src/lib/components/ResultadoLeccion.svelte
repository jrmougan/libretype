<script lang="ts">
  /**
   * El diálogo de fin de lección. Pinta lo que ha decidido `resultado.ts`: un mensaje
   * principal, el paso siguiente y, en segundo plano, lo demás.
   *
   * Los botones van fuera de lo que se desplaza: con la letra al 200% en una ventana
   * baja puede no caber todo, y lo que no puede quedar escondido es cómo seguir.
   */
  import { untrack } from 'svelte';
  import type { Stats } from '../keyboard/engine';
  import type { Destino, VistaResultado } from '../resultado';
  import RecordatorioPausa from './RecordatorioPausa.svelte';
  import TeclasGanadas from './TeclasGanadas.svelte';

  interface Props {
    vista: VistaResultado;
    stats: Stats;
    /** Tono con celebración: la franja de los dedos y el salto de las teclas ganadas. */
    celebra?: boolean;
    errorGuardado?: boolean;
    /** Toca sugerir un descanso. */
    descanso?: boolean;
    /** La tecla con la que se ha acabado, si aún no se ha soltado (`code`). */
    teclaPulsada?: string | null;
    onAccion: (destino: Destino) => void;
  }

  let {
    vista, stats, celebra = false, errorGuardado = false, descanso = false, teclaPulsada = null, onAccion,
  }: Props = $props();

  /** La franja celebra algo que se acaba de conseguir: sin superar la lección no toca. */
  const conFranja = $derived(celebra && vista.caso !== 'pendiente' && vista.caso !== 'ya-superada');

  let titulo: HTMLHeadingElement;
  let principal: HTMLButtonElement;
  let cuerpo: HTMLDivElement;
  /** No cabe todo: el cuerpo se desplaza y tiene que poder hacerlo con el teclado. */
  let desborda = $state(false);

  /**
   * Quien teclea va lanzado: el espacio o el Intro de después de la última letra
   * llegaban al botón y el resultado se cerraba sin haberlo visto.
   */
  const ESPERA_MS = 700;
  /** Si el sistema se come el `keyup`, nadie puede quedarse encerrado en el diálogo. */
  const TOPE_MS = 5000;
  let listo = false;
  /** Pulsadas cuando aún no tocaba: al soltarlas tampoco activan nada. */
  const frenadas = new Set<string>();

  const activa = (e: KeyboardEvent): boolean => e.key === ' ' || e.key === 'Enter';

  function alPulsar(e: KeyboardEvent): void {
    if (!activa(e)) return;
    if (listo && !e.repeat) { frenadas.delete(e.code); return; }
    e.preventDefault();
    frenadas.add(e.code);
  }
  // Espacio activa el botón al soltarlo, no al pulsarlo.
  function alSoltar(e: KeyboardEvent): void {
    if (activa(e) && frenadas.delete(e.code)) e.preventDefault();
  }

  // El diálogo nativo mantiene Tab dentro y hace inerte el fondo. Al cerrarlo
  // restaura el foco de quien lo abrió.
  function abrir(dialogo: HTMLDialogElement): { destroy: () => void } {
    let pulsada = untrack(() => teclaPulsada);
    let pasada = false;

    /** El foco empieza en el título y pasa al botón cuando el botón ya responde. */
    function revisar(): void {
      if (listo || !pasada || pulsada) return;
      listo = true;
      if (!dialogo.contains(document.activeElement) || document.activeElement === titulo) principal.focus();
    }
    function soltar(e?: Event): void {
      if (e instanceof KeyboardEvent && e.code !== pulsada) return;
      pulsada = null;
      revisar();
    }

    dialogo.showModal();
    titulo.focus();
    const espera = setTimeout(() => { pasada = true; revisar(); }, ESPERA_MS);
    const tope = setTimeout(() => soltar(), TOPE_MS);
    // En la ventana: al soltarla, el campo donde se pulsó ya está desactivado.
    window.addEventListener('keyup', soltar);
    window.addEventListener('blur', soltar);

    const medir = (): void => { desborda = cuerpo.scrollHeight > cuerpo.clientHeight + 1; };
    medir();
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir);
    observador?.observe(cuerpo);

    return {
      destroy: () => {
        clearTimeout(espera);
        clearTimeout(tope);
        window.removeEventListener('keyup', soltar);
        window.removeEventListener('blur', soltar);
        observador?.disconnect();
        dialogo.close();
      },
    };
  }
</script>

<!-- Superpuesto: aparecer no puede mover el teclado de sitio. El <dialog> ocupa
     la ventana y pinta el velo; la caja va centrada encima. -->
<dialog
  id="dialogo-resultado"
  class="capa"
  use:abrir
  aria-labelledby="resultado-titulo"
  aria-describedby="resultado-desc"
  onkeydowncapture={alPulsar}
  onkeyupcapture={alSoltar}
  oncancel={(e) => { e.preventDefault(); onAccion('repetir'); }}
>
  <!-- Una sola región viva en todo el diálogo: anidar otra (en el <dialog> o en
       el aviso de guardado) hacía que el lector anunciase lo mismo dos veces. -->
  <div class="resultado" class:celebra={celebra && vista.record} class:cierre={vista.cierre}
       data-caso={vista.caso} aria-live="polite">
    <!-- La franja con los colores de los dedos es del tono con celebración: en
         el tranquilo, el resultado no se adorna; y sin superar la lección, tampoco. -->
    {#if conFranja}<div class="franja" aria-hidden="true"></div>{/if}
    <!-- Se puede enfocar solo cuando hay que desplazarlo: es la única manera de leerlo
         entero con el teclado. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="res-cuerpo" bind:this={cuerpo} tabindex={desborda ? 0 : undefined}>
      <div class="res-cab">
        <!-- El récord se dice con la estrella y la palabra, no solo con el color. -->
        {#if vista.record}<span class="chip celebra chip-record">★ Récord</span>{/if}
        <h2 id="resultado-titulo" bind:this={titulo} tabindex="-1">{vista.titulo}</h2>
      </div>
      <div id="resultado-desc">
        {#each vista.detalle as frase (frase)}<p class="detalle">{frase}</p>{/each}
        {#if vista.objetivo}<p class="note objetivo">{vista.objetivo}</p>{/if}
        {#if vista.teclas.length > 0}<TeclasGanadas teclas={vista.teclas} salta={celebra} costaron={vista.costoLoNuevo} />{/if}
        <!-- En pequeño y en una frase: informa a quien la busca y no pone nota. -->
        <p class="note cifras">
          <span>{stats.accuracy}% de precisión,</span>
          <span>{stats.wpm} {stats.wpm === 1 ? 'palabra' : 'palabras'} por minuto.</span>
        </p>
      </div>
      {#if vista.secundario}<p class="secundario {vista.secundario.tipo}">{vista.secundario.texto}</p>{/if}
      {#if errorGuardado}
        <p class="note error-guardado">No se ha podido guardar el resultado. Esta práctica solo contará hasta que cierres la aplicación.</p>
      {/if}
      {#if descanso}<RecordatorioPausa />{/if}
    </div>
    <!-- El principal va el primero y se lleva el ancho. -->
    <div class="botones">
      <button class="primario" bind:this={principal}
              onclick={() => onAccion(vista.principal.destino)}>{vista.principal.texto}</button>
      {#each vista.otros as b (b.destino)}
        <button class:suave={b.destino === 'refuerzo' || b.destino === 'continua'}
                onclick={() => onAccion(b.destino)}>{b.texto}</button>
      {/each}
    </div>
  </div>
</dialog>

<style>
  dialog {
    color: var(--fg);
    max-width: none;
    max-height: none;
    margin: 0;
    border: 0;
  }
  /* El velo va en el propio diálogo y no en ::backdrop, que no hereda los
     tokens en todos los WebKit que soportamos. */
  dialog::backdrop { background: transparent; }
  .capa {
    position: fixed; inset: 0;
    width: 100%; height: 100%;
    display: grid; place-items: center;
    /* Con la altura de la ventana y no la del contenido: si no, la caja no encoge. */
    grid-template-rows: minmax(0, 1fr);
    background: var(--scrim);
    padding: var(--space-4);
  }
  .resultado {
    width: min(calc(40rem * var(--ui-scale)), 100%);
    display: flex;
    flex-direction: column;
    min-height: 0;
    max-height: 100%;
    overflow: hidden;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-panel);
  }
  .cierre { width: min(calc(46rem * var(--ui-scale)), 100%); }
  /* Los nueve colores de los dedos, en el orden del teclado. Decorativa: no
     dice nada que no diga el texto. */
  .franja {
    flex: none;
    height: calc(var(--space-2) + var(--space-1) / 2);
    background: linear-gradient(90deg,
      var(--finger-l-pinky) 0 11.11%, var(--finger-l-ring) 0 22.22%,
      var(--finger-l-middle) 0 33.33%, var(--finger-l-index) 0 44.44%,
      var(--finger-thumb) 0 55.55%, var(--finger-r-index) 0 66.66%,
      var(--finger-r-middle) 0 77.77%, var(--finger-r-ring) 0 88.88%,
      var(--finger-r-pinky) 0 100%);
  }
  .res-cuerpo {
    /* También es la referencia de los `.sr-only`: colgando del diálogo, lo desplazaban. */
    position: relative;
    flex: 0 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: grid;
    gap: var(--space-4);
    padding: var(--space-6) var(--space-6) var(--space-4);
  }
  .res-cuerpo:focus-visible { outline-offset: -3px; }
  .res-cab { display: grid; gap: var(--space-2); justify-items: start; }
  h2 { margin: 0; font-size: var(--text-xl); line-height: 1.2; overflow-wrap: anywhere; }
  .cierre h2 { font-size: var(--text-2xl); }
  /* El foco pasa por el título para que se lea, pero no es un control. */
  h2:focus { outline: none; }
  p { margin: 0; }
  #resultado-desc { display: grid; gap: var(--space-4); }
  .detalle { font-size: var(--text-md); line-height: 1.45; }
  .cierre .detalle { font-size: var(--text-lg); }
  .detalle + .objetivo { margin-top: calc(-1 * var(--space-2)); }
  .note { font-size: var(--text-base); line-height: 1.4; color: var(--fg-muted); }
  /* Es lo que hay que leer, no una nota: en tinta normal y junto a la precisión. */
  .objetivo { color: var(--fg); }
  .objetivo + .cifras { margin-top: calc(-1 * var(--space-3)); }
  .cifras { display: flex; flex-wrap: wrap; gap: 0 0.35em; }
  .secundario {
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-card);
    background: var(--surface-sunken);
    font-size: var(--text-base);
    line-height: 1.4;
  }
  .error-guardado { border-left: 4px solid var(--border-strong); padding-left: var(--space-3); }

  .botones {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-6) var(--space-6);
  }
  .botones button { min-height: var(--target-primario); }
  /* Fila propia para el principal: lleva dentro el nombre de la lección, y a su lado
     los demás competirían con él. */
  .botones .primario { flex: 1 0 100%; font-size: var(--text-md); }

  /* Con la letra grande cada fila cuesta el doble: menos aire, mismas piezas. */
  :global(.compacta) .capa { padding: var(--space-1); }
  :global(.compacta) .resultado { width: min(calc(46rem * var(--ui-scale)), 100%); }
  :global(.compacta) .res-cuerpo { padding: var(--space-3) var(--space-4) var(--space-2); gap: var(--space-2); }
  :global(.compacta) #resultado-desc { gap: var(--space-2); }
  :global(.compacta) h2 { font-size: var(--text-panel); }
  :global(.compacta) .cierre h2 { font-size: var(--text-xl); }
  :global(.compacta) .detalle, :global(.compacta) .cierre .detalle { font-size: var(--text-base); line-height: 1.3; }
  :global(.compacta) .note, :global(.compacta) .secundario { font-size: var(--text-sm); line-height: 1.3; }
  :global(.compacta) .detalle + .objetivo { margin-top: 0; }
  :global(.compacta) .objetivo + .cifras { margin-top: calc(-1 * var(--space-2)); }
  :global(.compacta) .secundario { padding: var(--space-2) var(--space-3); }
  :global(.compacta) .botones { padding: var(--space-1) var(--space-4) var(--space-3); }
  :global(.compacta) .botones button { padding: var(--space-1) var(--space-3); line-height: 1.2; }
  :global(.compacta) .botones .primario { flex: 1 1 auto; font-size: var(--text-base); }

  /* El récord se distingue por el chip y su texto, no solo por un color. */
  .resultado.celebra {
    animation: celebrar var(--motion-slow) var(--ease) 2 alternate;
  }
  @keyframes celebrar { from { transform: scale(1); } to { transform: scale(1.015); } }
  @media (prefers-reduced-motion: reduce) { .resultado.celebra { animation: none; } }
  :global(:root[data-motion="reducido"]) .resultado.celebra,
  :global(:root[data-motion="reduced"]) .resultado.celebra {
    animation: none;
  }
  @media (forced-colors: active) {
    .resultado { border-color: CanvasText; }
    .secundario { border: 1px solid CanvasText; }
    .franja { display: none; }
  }
</style>
