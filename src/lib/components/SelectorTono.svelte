<script lang="ts">
  /**
   * La primera pantalla. Dice qué es LibreType antes de pedir nada, deja agrandar la letra
   * y pregunta cómo se quiere la aplicación.
   *
   * Se pregunta por **preferencia, nunca por edad**.
   *
   * «¿Eres niño o mayor?» sería cometer exactamente el error que esta pantalla
   * viene a evitar: hacer que alguien se sienta clasificado y fuera de sitio.
   * Se describe lo que va a pasar y que la persona elija.
   */
  import type { Tono } from '../preferencias';
  import { VOCES } from '../voz';
  import Marca from './Marca.svelte';
  import TamanoTexto from './TamanoTexto.svelte';

  interface Props {
    onElegir: (tono: Tono) => void;
    escala?: number;
    /** El tamaño va ya aquí: quien necesita la letra grande no puede tener que leer en
        pequeño para encontrar dónde se agranda. */
    onEscala?: (escala: number) => void;
  }

  let { onElegir, escala = 1, onEscala }: Props = $props();

  const OPCIONES: { tono: Tono; nombre: string; detalle: string }[] = [
    { tono: 'juego', nombre: 'Con celebración', detalle: 'Colores vivos y una felicitación cada vez que terminas algo.' },
    { tono: 'sobrio', nombre: 'Tranquila', detalle: 'Sin adornos ni celebraciones. Te dice lo que ha pasado y ya está.' },
  ];
  /** Las primeras teclas que se aprenden, como las enseña el resultado. */
  const TECLAS = [['a', 'l-pinky'], ['s', 'l-ring'], ['d', 'l-middle'], ['f', 'l-index']];
</script>

<div class="bienvenida">
  <div class="presenta">
    <Marca tamano={3.5} />
    <h2>Aprende a escribir sin mirar el teclado, a tu ritmo</h2>
  </div>

  {#if onEscala}<TamanoTexto id="tamano-inicio" compacto {escala} onCambiar={onEscala} />{/if}

  <section class="selector" aria-labelledby="tono-tit">
    <h2 id="tono-tit">¿Cómo prefieres que sea la aplicación?</h2>
    <p class="intro">
      Solo cambia cómo se ve y cómo te habla. Todo lo demás —las lecciones, el
      tamaño de la letra, los ajustes— es igual en las dos. Puedes cambiarlo
      cuando quieras.
    </p>

    <!-- Cada tarjeta enseña en pequeño el resultado de una lección, no una
         descripción: la franja, las teclas y la frase son las de verdad. -->
    <div class="opciones">
      {#each OPCIONES as o (o.tono)}
        <button class={['opcion', o.tono]} onclick={() => onElegir(o.tono)}>
          <span class="muestra" aria-hidden="true">
            <span class="mini">
              {#if o.tono === 'juego'}<span class="franja"></span>{/if}
              <span class="mini-titulo">{VOCES[o.tono].superada}</span>
              <span class="teclas">
                {#each TECLAS as [letra, dedo], n (letra)}
                  <span class="tecla" style:--dedo="var(--finger-{dedo})" style:--i={n}>{letra}</span>
                {/each}
              </span>
            </span>
          </span>
          <span class="contenido">
            <span class="nombre">{o.nombre}</span>
            <span class="detalle">{o.detalle}</span>
          </span>
        </button>
      {/each}
    </div>
  </section>
</div>

<style>
  .bienvenida { display: grid; gap: var(--space-6); max-width: 60rem; }
  .presenta { display: flex; align-items: center; gap: var(--space-4); }
  h2 { margin: 0; font-size: var(--text-2xl); line-height: 1.15; text-wrap: balance; }
  .selector { display: grid; gap: var(--space-3); }
  .selector h2 { font-size: calc(1.5rem * var(--ui-scale)); }
  .intro { margin: 0; color: var(--fg-muted); font-size: var(--text-base); line-height: 1.5; max-width: 80ch; }

  .opciones {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17.5rem), 1fr));
    gap: var(--space-4);
    /* Hueco para el canto de la tarjeta de celebración. */
    padding-bottom: var(--space-1);
  }

  /* Objetivo de pulsación amplio: aquí se decide con el ratón o con el dedo, y
     el público incluye a quien tiene menos precisión motora. La tarjeta entera
     es el botón. */
  .opcion {
    display: grid;
    grid-template-rows: auto 1fr;
    padding: 0;
    overflow: hidden;
    text-align: left;
    min-height: calc(var(--target-min) * 3);
    border: 2px solid var(--border-strong);
    border-radius: var(--radius-panel);
  }
  .opcion:hover:not(:disabled) { background: var(--surface); border-color: var(--accent); }

  /* «Con celebración» se anuncia ya desde el borde: color y canto de
     celebración, como el chip de récord que se verá al terminar una lección. */
  .opcion.juego {
    border-color: var(--muestra-juego-chip);
    box-shadow: 0 4px 0 var(--celebracion-deep);
  }
  .opcion.juego:hover:not(:disabled) {
    border-color: var(--muestra-juego-chip);
    transform: translateY(-2px);
  }

  .muestra { display: grid; place-items: center; padding: var(--space-4); background: var(--surface-sunken); }
  .juego .muestra { background: var(--muestra-juego-bg); }
  /* El diálogo de fin de lección, en pequeño: mismo papel, misma franja, mismas teclas. */
  .mini {
    display: grid;
    justify-items: start;
    gap: var(--space-2);
    width: min(100%, calc(17rem * var(--ui-scale)));
    padding: var(--space-3) var(--space-4) var(--space-4);
    overflow: hidden;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
  }
  .franja {
    justify-self: stretch;
    height: var(--space-2);
    margin: calc(-1 * var(--space-3)) calc(-1 * var(--space-4)) 0;
    background: linear-gradient(90deg,
      var(--finger-l-pinky) 0 11.11%, var(--finger-l-ring) 0 22.22%,
      var(--finger-l-middle) 0 33.33%, var(--finger-l-index) 0 44.44%,
      var(--finger-thumb) 0 55.55%, var(--finger-r-index) 0 66.66%,
      var(--finger-r-middle) 0 77.77%, var(--finger-r-ring) 0 88.88%,
      var(--finger-r-pinky) 0 100%);
  }
  .mini-titulo { font-size: var(--text-lg); font-weight: 700; line-height: 1.2; }
  .teclas { display: flex; gap: var(--space-1); }
  .tecla {
    display: grid;
    place-items: center;
    width: calc(2rem * var(--ui-scale));
    height: calc(2rem * var(--ui-scale));
    background: var(--dedo);
    color: var(--on-finger);
    border-radius: var(--radius-sm);
    font-family: var(--font-key);
    font-weight: 700;
    line-height: 1;
  }
  /* Al pasar por la de celebración, las teclas saltan como al superar una lección. */
  .juego:is(:hover, :focus-visible) .tecla {
    animation: saltar var(--celebra-salto) var(--ease) 1;
    animation-delay: calc(110ms * var(--i));
  }
  @keyframes saltar {
    40% { transform: translateY(-22%) scale(1.14); }
    75% { transform: translateY(6%) scale(0.97); }
  }

  .contenido {
    display: grid;
    gap: var(--space-1);
    align-content: start;
    padding: var(--space-3) var(--space-4) var(--space-4);
  }
  .nombre { font-size: var(--text-cifra); font-weight: 700; line-height: 1.3; }
  .detalle { color: var(--fg-muted); font-size: var(--text-base); font-weight: 400; line-height: 1.4; }

  /* Con la letra grande cada línea cuesta el doble: menos aire y un escalón menos de
     letra, para que las dos opciones se vean sin desplazarse. */
  :global(.app.compacta) .bienvenida { gap: var(--space-2); max-width: none; }
  :global(.app.compacta) .presenta { gap: var(--space-2); }
  :global(.app.compacta) .presenta :global(.marca) { height: calc(1.75rem * var(--ui-scale)); }
  :global(.app.compacta) .bienvenida h2 { font-size: var(--text-lg); }
  :global(.app.compacta) .selector { gap: var(--space-1); }
  :global(.app.compacta) .intro { font-size: var(--text-sm); line-height: 1.25; max-width: none; }
  :global(.app.compacta) .opciones { gap: var(--space-3); }
  :global(.app.compacta) .muestra { padding: var(--space-1); }
  :global(.app.compacta) .mini { grid-template-columns: 1fr auto; align-items: center; width: 100%; padding: var(--space-1) var(--space-2); gap: var(--space-1); border-radius: var(--radius); }
  :global(.app.compacta) .franja { grid-column: 1 / -1; height: var(--space-1); margin: calc(-1 * var(--space-1)) calc(-1 * var(--space-2)) 0; }
  :global(.app.compacta) .mini-titulo { font-size: var(--text-sm); }
  :global(.app.compacta) .teclas .tecla { width: calc(1.25rem * var(--ui-scale)); height: calc(1.25rem * var(--ui-scale)); font-size: var(--text-sm); }
  :global(.app.compacta) .contenido { padding: var(--space-1) var(--space-3) var(--space-2); gap: 0; }
  :global(.app.compacta) .nombre { font-size: var(--text-base); }
  :global(.app.compacta) .detalle { font-size: var(--text-sm); line-height: 1.25; }

  /* Con ancho de sobra, tampoco hace falta apretar la letra. */
  @media (min-width: 1180px) {
    :global(.app.compacta) .intro, :global(.app.compacta) .detalle, :global(.app.compacta) .mini-titulo { font-size: var(--text-base); }
    :global(.app.compacta) .nombre { font-size: var(--text-md); }
  }

  @media (prefers-reduced-motion: reduce) {
    .opcion.juego:hover:not(:disabled) { transform: none; }
    .juego .teclas .tecla { animation: none; }
  }
  :global(:root[data-motion="reducido"]) .opcion.juego:hover:not(:disabled),
  :global(:root[data-motion="reduced"]) .opcion.juego:hover:not(:disabled) { transform: none; }
  :global(:root[data-motion="reducido"]) .juego .teclas .tecla,
  :global(:root[data-motion="reduced"]) .juego .teclas .tecla { animation: none; }
  @media (forced-colors: active) {
    .franja { display: none; }
    .tecla { border: 1px solid CanvasText; background: Canvas; color: CanvasText; }
  }
</style>
