<script lang="ts">
  /**
   * La barra de arriba. Dice dónde se está y cómo se sale de ahí, y nada más:
   *
   * - `inicio`: la marca, Progreso y Ajustes.
   * - `practica`: Inicio, el título de lo que se practica, dos cifras discretas y Pausar.
   *   Lo demás (empezar de nuevo, Ajustes) está en la tarjeta de pausa: mientras se
   *   teclea, cada control de aquí compite con el texto.
   * - `aparte`: las pantallas que no son ni una cosa ni la otra (la lección cero, la
   *   prueba de colocación, el editor de texto propio): Inicio, la marca y Ajustes.
   * - `entrada`: antes de saber quién practica o qué tono quiere, no hay Inicio al que ir.
   */
  import type { EstadoActualizacion } from '../actualizacion';
  import type { Stats } from '../keyboard/engine';
  import { QUE_ES_PPM } from '../voz';
  import Icono from './Icono.svelte';
  import Marca from './Marca.svelte';

  interface Props {
    modo: 'entrada' | 'inicio' | 'practica' | 'aparte';
    /** Lo que se practica («5 · Tildes»). Es el único sitio donde se ve. */
    titulo?: string;
    pausado?: boolean;
    /** `null` si no hay que enseñarlas. */
    stats?: Stats | null;
    /** Solo las fases que piden algo de la persona; lo demás vive en Ajustes. */
    aviso?: Extract<EstadoActualizacion, { fase: 'disponible' | 'descargando' | 'lista' }> | null;
    panel?: string | null;
    hayProgreso?: boolean;
    onInicio: () => void;
    onPausar: () => void;
    onPanel: (cual: 'progreso' | 'ajustes') => void;
    onDescargar: () => void;
    onReiniciarApp: () => void;
  }

  let {
    modo, titulo = '', pausado = false, stats = null, aviso = null, panel = null, hayProgreso = false,
    onInicio, onPausar, onPanel, onDescargar, onReiniciarApp,
  }: Props = $props();

  /** Con cuatro letras escritas, la velocidad salta de 0 a 180 y no dice nada. */
  const MINIMO_PARA_MEDIR = 20;
  const medible = $derived(stats !== null && stats.typed >= MINIMO_PARA_MEDIR);

  /**
   * El botón anuncia Esc, pero quien lo escucha es el campo de captura: con el foco aquí no
   * pasaba nada. Sin la repetición, o mantenerla pausaría y seguiría sin parar.
   */
  function alPulsarPausar(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || e.repeat) return;
    e.preventDefault();
    onPausar();
  }
</script>

{#snippet cifra(valor: number | undefined, unidad: string)}
  {#if medible}{valor}{:else}<span aria-hidden="true">–</span><span class="sr-only">todavía no</span>{/if}<small>{unidad}</small>
{/snippet}

<header class={['barra', `modo-${modo}`, { 'con-aviso': aviso && modo !== 'practica' }]}>
  {#if modo === 'practica' || modo === 'aparte'}
    <button type="button" class="btn-barra contorno ir-inicio" onclick={onInicio}><Icono nombre="inicio" />Inicio</button>
  {/if}

  {#if modo === 'practica'}
    <h1 class="titulo" title={titulo}>{titulo}</h1>

    <!-- Quien se distrae o se agobia con los números puede quitarlos de la vista;
         el resultado se sigue enseñando al terminar. -->
    {#if stats}
      <dl class="metricas">
        <div class="velocidad" title={QUE_ES_PPM}><dt>Velocidad</dt><dd>{@render cifra(stats.wpm, 'ppm')}</dd></div>
        <div><dt>Precisión</dt><dd>{@render cifra(stats.accuracy, '%')}</dd></div>
      </dl>
    {/if}

    <!-- Con el intento en pausa, seguir se pulsa en la tarjeta: dos botones para lo
         mismo solo harían dudar de si hacen lo mismo. -->
    <button type="button" class="btn-barra contorno pausar" aria-keyshortcuts="Escape" disabled={pausado} onclick={onPausar} onkeydown={alPulsarPausar}>
      <Icono nombre="pausa" />Pausar<kbd aria-hidden="true">Esc</kbd>
    </button>
  {:else}
    <h1 class="logo"><Marca tamano={1.5} /><span>Libre<span class="logo-type">Type</span></span></h1>

    <div class="acciones">
      <!--
        role="status" y no "alert": se anuncia cuando el lector de pantalla
        termine lo que esté diciendo. Nunca instala ni reinicia solo; las dos cosas
        son un clic. Durante la práctica no sale: reiniciar tiraría el intento, y
        sigue aquí al volver a Inicio.
      -->
      {#if aviso}
        <div class="actualizacion" role="status">
          {#if aviso.fase === 'disponible'}
            <button class="primario" onclick={onDescargar} title={aviso.notas || undefined}>
              Actualizar <small>a la {aviso.version}</small>
            </button>
          {:else if aviso.fase === 'descargando'}
            <span class="act-texto">
              Descargando{aviso.pct >= 0 ? ` ${aviso.pct}%` : '…'}
            </span>
          {:else}
            <button class="primario" onclick={onReiniciarApp}>
              Actualizar <small>y reiniciar</small>
            </button>
          {/if}
        </div>
      {/if}
      {#if modo === 'inicio' && hayProgreso}
        <button
          type="button"
          class="btn-barra contorno"
          aria-expanded={panel === 'progreso'}
          aria-controls="panel-dialogo"
          aria-haspopup="dialog"
          onclick={() => onPanel('progreso')}
        >
          <Icono nombre="progreso" />Progreso
        </button>
      {/if}
      <button
        type="button"
        class="btn-barra contorno"
        aria-expanded={panel === 'ajustes'}
        aria-controls="panel-dialogo"
        aria-haspopup="dialog"
        onclick={() => onPanel('ajustes')}
      >
        <Icono nombre="ajustes" />Ajustes
      </button>
    </div>
  {/if}
</header>

<style>
  /* Una sola fila siempre: si dependiera de lo que cabe, pasar de 100% a 99% de
     precisión la cambiaría de altura a mitad de lección. Lo que cede es el título. */
  .barra {
    display: flex;
    align-items: center;
    gap: var(--space-3) var(--space-4);
    min-width: 0;
    padding: var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }
  .barra > :not(.titulo) { flex: none; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2); white-space: nowrap; }
  h1 { margin: 0; }
  .logo {
    line-height: 1;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-cifra);
    font-weight: 700;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }
  /* Solo el color separa «Type», pero no comunica nada: es la marca. */
  .logo-type { color: var(--accent-ink); }

  /* Dos líneas como mucho; entero, en el nombre accesible y al pasar el ratón. */
  .titulo {
    flex: 1 1 0;
    min-width: 0;
    font-size: var(--text-lg);
    line-height: 1.15;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    overflow: hidden;
  }

  /* Discretas: se consultan, no se persiguen. */
  .metricas { display: flex; gap: var(--space-4); margin: 0; color: var(--fg-muted); }
  /* Ancho reservado: que las cifras crezcan no puede mover el resto de la barra. */
  .metricas div { display: flex; flex-direction: column; min-width: 6ch; }
  .metricas .velocidad { min-width: 7ch; }
  .metricas dt { font-size: var(--text-xs); line-height: 1.2; }
  .metricas dd { margin: 0; font-size: var(--text-md); font-weight: 700; line-height: 1.2; white-space: nowrap; }
  .metricas small { font-size: var(--text-xs); font-weight: 500; margin-left: 0.25em; }

  kbd {
    font-family: var(--font-key);
    font-size: var(--text-rotulo);
    font-weight: 500;
    line-height: 1.5;
    padding: 0 var(--space-1);
    color: var(--fg-muted);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
  }

  .acciones { display: flex; gap: var(--space-2); margin-left: auto; align-items: center; }

  /* El aviso de versión nueva vive con los demás botones de la barra y solo
     aparece cuando hay algo que hacer. El texto es corto y el detalle va en el
     <small>. */
  .actualizacion { display: flex; align-items: center; }
  /* El principal (base.css), a la medida de la barra: sin el alto de más ni el
     canto, que aquí se lo quitarían al contenido. */
  .actualizacion button {
    min-height: var(--target-min);
    padding-inline: var(--space-3);
    box-shadow: none;
  }
  /* El color no es lo que lo distingue: el texto ya dice qué hace. */
  .actualizacion small { font-size: var(--text-xs); opacity: 0.9; }
  .act-texto { font-size: var(--text-sm); color: var(--fg-muted); white-space: nowrap; }

  /* Letra grande: fuera lo que se repite, sin sacarlo del árbol. Las métricas ya
     llevan su unidad, y la marca le cede el sitio al aviso solo cuando lo hay. */
  :global(.app.compacta) .metricas dt,
  :global(.app.compacta) .con-aviso .logo,
  :global(.app.compacta) .modo-aparte .logo,
  :global(.app.compacta) .actualizacion small {
    position: absolute; width: 1px; height: 1px;
    overflow: hidden; clip-path: inset(50%);
  }
  :global(.app.compacta) .barra { padding: calc(var(--space-1) / 2) var(--space-2); gap: calc(var(--space-1) / 2) var(--space-2); }
  :global(.app.compacta) .barra button { padding: 0 var(--space-3); gap: var(--space-1); }
  /* El relleno, para que el recorte no se lleve los rabitos de la «y» o la «ç». */
  :global(.app.compacta) .titulo { font-size: var(--text-base); line-height: 1.1; padding-bottom: 0.15em; margin-bottom: -0.15em; }
  :global(.app.compacta) .metricas { gap: var(--space-2); }
  :global(.app.compacta) .metricas dd { font-size: var(--text-base); font-weight: 500; }
  :global(.app.compacta) .metricas div { min-width: 4.5ch; }
  :global(.app.compacta) .metricas .velocidad { min-width: 6ch; }

  @media (max-width: 1100px) {
    .actualizacion small {
      position: absolute; width: 1px; height: 1px;
      overflow: hidden; clip-path: inset(50%);
    }
  }
  /* Pantallas bajas: la barra se aprieta para dejarle sitio al teclado. */
  @media (max-height: 620px) {
    .barra { padding: var(--space-1) var(--space-3); }
  }
</style>
