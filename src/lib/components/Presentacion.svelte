<script lang="ts">
  /**
   * Las teclas nuevas de una lección, antes de pedir que se escriba nada con ellas:
   * cuáles son, dónde están y con qué gesto se pulsan. Y, al acabar el calentamiento,
   * la misma pantalla dice que ya se conocen y abre la lección.
   *
   * Las frases salen de `tecnica.ts`, que las deduce de la distribución. Aquí no hay
   * ni umbral ni medida: se presenta, no se examina.
   */
  import { onMount } from 'svelte';
  import { buildIndex, type Layout } from '../keyboard/layouts';
  import { MAX_GESTOS, tecnicaDe } from '../lecciones/tecnica';
  import type { Lesson } from '../lecciones/tipos';
  import Keyboard from './Keyboard.svelte';

  interface Props {
    leccion: Lesson;
    layout: Layout;
    /**
     * `nueva`: antes de empezar. `conocidas`: al acabar el calentamiento. `consulta`: se
     * ha abierto con el texto a medias, que sigue esperando tal cual.
     */
    momento?: 'nueva' | 'conocidas' | 'consulta';
    onProbar: () => void;
    onTexto: () => void;
  }

  let { leccion, layout, momento = 'nueva', onProbar, onTexto }: Props = $props();

  const uid = $props.id();
  const tecnica = $derived(tecnicaDe(leccion, layout));
  const senaladas = $derived(new Set([...tecnica.teclas, ...tecnica.modificadores]));
  /** Lo que se estrena, tal como está en la tecla: de una vocal con tilde, el acento. */
  const signos = $derived.by(() => {
    const indice = buildIndex(layout);
    return new Set([...leccion.nuevas].flatMap((ch) => indice.get(ch)?.[0].char ?? []));
  });
  /** Con muchas, señalarlas todas como «la siguiente» no señala ninguna. */
  const objetivos = $derived(tecnica.teclas.size > MAX_GESTOS ? undefined : tecnica.teclas);

  let principal = $state<HTMLButtonElement | null>(null);
  // Sin desplazar: si no cabe todo, se empieza a leer por arriba, y los botones se quedan
  // pegados abajo, a la vista.
  onMount(() => principal?.focus({ preventScroll: true }));

  /** Mantener pulsado el Intro con el que se llegó aquí no puede saltarse la pantalla. */
  function sinRepetir(e: KeyboardEvent): void {
    if (e.repeat && e.key === 'Enter') e.preventDefault();
  }
</script>

<!-- El manejador solo recoge las teclas de los botones de dentro: no es un control. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section class="presentacion" aria-labelledby="{uid}-tit" onkeydown={sinRepetir}>
  <h2 id="{uid}-tit">{momento === 'conocidas' ? 'Ya las conoces' : tecnica.titulo}</h2>

  {#if momento === 'conocidas'}
    <p class="gestos" id="{uid}-que">Ahora, las mismas teclas en un texto. Sin prisa.</p>
  {:else}
    <ul class="gestos" id="{uid}-que">
      {#each tecnica.gestos as gesto (gesto)}<li>{gesto}</li>{/each}
    </ul>
  {/if}

  <div class="teclado">
    <Keyboard
      {layout}
      held={new Set<string>()}
      variante="reposo"
      guia={senaladas}
      {objetivos}
      {signos}
      etiqueta="Teclado en pantalla con las teclas nuevas señaladas."
    />
  </div>

  <div class="botones">
    {#if momento === 'nueva'}
      <button type="button" class="primario" bind:this={principal} aria-describedby="{uid}-que" onclick={onProbar}>Probar las teclas</button>
      <button type="button" class="enlace" onclick={onTexto}>Ir directamente al texto</button>
    {:else if momento === 'conocidas'}
      <button type="button" class="primario" bind:this={principal} aria-describedby="{uid}-que" onclick={onTexto}>Empezar la lección</button>
      <button type="button" class="enlace" onclick={onProbar}>Probarlas otra vez</button>
    {:else}
      <button type="button" class="primario" bind:this={principal} aria-describedby="{uid}-que" onclick={onTexto}>Volver al texto</button>
    {/if}
  </div>
</section>

<style>
  /* El teclado es lo que cede, como en la práctica: las frases y los botones ocupan lo
     justo. Todo a la vista a la vez, que la frase se entiende mirando la tecla. Con
     suelo: si ni así cabe (OpenDyslexic al 200% en una ventana baja), se desplaza la
     escena, que es mejor que un teclado que no se ve. */
  .presentacion {
    /* Cerca de lo que mide en la práctica, donde se va a usar. En una ventana normal son
       los 68rem de siempre. */
    --ancho-teclado: min(100cqw, max(68rem * var(--ui-scale), min(145vh, 100rem * var(--ui-scale))));
    /* Ancho entre alto del dibujo, algo por debajo del real (2,92) para que quepa entero.
       Lo comprueba geometria.test.ts. */
    --proporcion: 2.9;
    display: grid;
    /* La fila del teclado crece hasta lo que mide a ese ancho y no más: lo que sobra se
       reparte fuera del conjunto, y no entre la frase y la tecla de la que habla. */
    grid-template-rows: auto auto minmax(min(26vh, 200px), calc(var(--ancho-teclado) / var(--proporcion))) auto;
    align-content: safe center;
    gap: var(--space-4);
    min-height: 0;
    justify-items: center;
    width: min(100%, var(--ancho-practica));
    justify-self: center;
  }
  h2 { margin: 0; font-size: var(--text-2xl); line-height: 1.2; text-align: center; }
  .gestos { margin: 0; padding: 0; max-width: 100%; font-size: var(--text-panel); line-height: 1.35; }
  ul.gestos { list-style: none; display: grid; gap: var(--space-1); }
  /* Sangría francesa: al partirse una frase se sigue viendo dónde empieza la siguiente. */
  li { padding-left: 1em; text-indent: -1em; }
  p.gestos { text-align: center; }
  .teclado { width: min(100%, var(--ancho-teclado)); justify-self: center; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); }
  .botones { position: sticky; bottom: 0; z-index: 1; background: var(--bg); box-shadow: 0 var(--space-3) 0 var(--bg); width: 100%; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--space-2) var(--space-4); }

  .botones button { font-size: var(--text-lg); }

  /* Pantalla grande: hay sitio para separar las partes, y las frases van centradas bajo su
     título. Con la letra grande no sobra nada: se queda como en las demás. */
  @media (min-height: 900px) {
    :global(.app:not(.compacta)) .presentacion { gap: var(--space-8); }
    :global(.app:not(.compacta)) h2 { margin-bottom: calc(-1 * var(--space-4)); }
    :global(.app:not(.compacta)) li { padding-left: 0; text-indent: 0; text-align: center; text-wrap: balance; }
  }

  /* Ventana baja: «Puntuación» tiene cinco frases y a este tamaño le quitaban el sitio al
     teclado. Se quedan en 20px. */
  @media (max-height: 700px) {
    .gestos { font-size: var(--text-lg); }
    .presentacion { gap: var(--space-3); }
  }

  /* Letra grande: las mismas frases, en la letra pequeña de esa escala, que ya mide
     más que la normal, y a todo el ancho. */
  :global(.app.compacta) .presentacion { gap: var(--space-1); }
  :global(.app.compacta) h2 { font-size: var(--text-lg); line-height: 1.1; }
  :global(.app.compacta) .gestos { max-width: none; font-size: var(--text-sm); line-height: 1.2; }
  :global(.app.compacta) ul.gestos { gap: 0; }
  :global(.app.compacta) .botones { flex-wrap: nowrap; }
  :global(.app.compacta) .botones button { font-size: var(--text-base); padding-block: 0; line-height: 1.1; overflow: clip; }
</style>
