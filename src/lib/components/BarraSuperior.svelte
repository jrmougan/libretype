<script lang="ts">
  /** La barra de arriba: qué se practica, los controles del intento y los paneles. */
  import type { Snippet } from 'svelte';
  import type { EstadoActualizacion } from '../actualizacion';
  import type { Stats } from '../keyboard/engine';
  import { QUE_ES_PPM } from '../voz';

  interface Props {
    practicando: boolean;
    pausado: boolean;
    /** `null` si no hay que enseñarlas. */
    stats: Stats | null;
    total: number;
    /** Solo las fases que piden algo de la persona; lo demás vive en Ajustes. */
    aviso: Extract<EstadoActualizacion, { fase: 'disponible' | 'descargando' | 'lista' }> | null;
    panel: string | null;
    progresoDeshabilitado: boolean;
    onReiniciar: () => void;
    onPausar: () => void;
    onPanel: (cual: 'progreso' | 'ajustes') => void;
    onInstalar: () => void;
    onReiniciarApp: () => void;
    children: Snippet;
  }

  let {
    practicando, pausado, stats, total, aviso, panel, progresoDeshabilitado,
    onReiniciar, onPausar, onPanel, onInstalar, onReiniciarApp, children,
  }: Props = $props();
</script>

<header class="barra">
  <h1 class="logo">Libre<span class="logo-type">Type</span></h1>

  {@render children()}

  {#if practicando}
    <div class="controles-intento">
      <button
        type="button"
        class="btn-barra btn-intento"
        onclick={onReiniciar}
        aria-label="Reiniciar esta lección"
      >
        <!-- El icono acompaña al texto, no lo sustituye: «↺» a secas no lo
             entiende todo el mundo. -->
        <span class="ico ico-reiniciar" aria-hidden="true"></span>Reiniciar
      </button>
      <button
        type="button"
        class="btn-barra btn-intento"
        class:activo={pausado}
        onclick={onPausar}
        aria-label={pausado ? 'Reanudar lección' : 'Pausar lección'}
      >
        <span class="ico {pausado ? 'ico-seguir' : 'ico-pausa'}" aria-hidden="true"></span>{pausado ? 'Reanudar' : 'Pausar'}
      </button>
    </div>

    <!-- Quien se distrae o se agobia con los números puede quitarlos de la vista;
         el resultado se sigue enseñando al terminar. -->
    {#if stats}
      <dl class="metricas">
        <div title={QUE_ES_PPM}><dt>Velocidad</dt><dd>{stats.wpm}<small>ppm</small></dd></div>
        <div><dt>Precisión</dt><dd>{stats.accuracy}<small>%</small></dd></div>
        <div><dt>Avance</dt><dd>{stats.typed}<small>/{total}</small></dd></div>
      </dl>
    {/if}
  {/if}

  <div class="acciones">
    <!--
      role="status" y no "alert": se anuncia cuando el lector de pantalla
      termine lo que esté diciendo, no interrumpiendo a media lección. Nunca
      instala ni reinicia solo; las dos cosas son un clic.
    -->
    {#if aviso}
      <div class="actualizacion" role="status">
        {#if aviso.fase === 'disponible'}
          <button
            class="primario"
            onclick={onInstalar}
            title={aviso.notas || undefined}
          >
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
    <button
      class="btn-barra contorno"
      aria-expanded={panel === 'progreso'}
      aria-controls="panel-dialogo"
      aria-haspopup="dialog"
      disabled={progresoDeshabilitado}
      onclick={() => onPanel('progreso')}
    >
      Progreso
    </button>
    <button
      class="btn-barra contorno"
      aria-expanded={panel === 'ajustes'}
      aria-controls="panel-dialogo"
      aria-haspopup="dialog"
      onclick={() => onPanel('ajustes')}
    >
      Ajustes
    </button>
  </div>
</header>

<style>
  .barra {
    display: flex;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    flex-wrap: wrap;
    padding: var(--space-2) var(--space-4);
    border-bottom: 1px solid var(--border);
    background: var(--surface);
  }
  .logo {
    margin: 0;
    font-size: var(--text-cifra);
    font-weight: 700;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }
  /* Solo el color separa «Type», pero no comunica nada: es la marca. */
  .logo-type { color: var(--accent-ink); }

  /* Las métricas van en bloque, sobre fondo hundido. La barra no puede ganar
     altura con ello: aprietan el interlineado y caben en --target-min. */
  .metricas {
    display: flex;
    gap: var(--space-4);
    margin: 0;
    padding: calc(var(--space-1) / 2) var(--space-3);
    background: var(--surface-sunken);
    border-radius: var(--radius);
  }
  /* Ancho reservado: que las cifras crezcan no puede mover el resto de la barra. */
  .metricas div { display: flex; flex-direction: column; min-width: 5ch; }
  .metricas dt { font-size: var(--text-xs); color: var(--fg-muted); line-height: 1.1; }
  .metricas dd {
    margin: 0; font-size: var(--text-cifra); font-weight: 700; line-height: 1;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .metricas small { font-size: var(--text-xs); font-weight: 500; color: var(--fg-muted); }

  .controles-intento { display: flex; gap: var(--space-1); }
  .btn-intento {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
    padding-inline: var(--space-3);
    white-space: nowrap;
  }
  /* Iconos dibujados con CSS y no con caracteres: así no entran en el nombre
     accesible ni en el textContent del botón. */
  .ico { display: inline-block; flex: none; width: 1em; height: 1em; }
  .ico-reiniciar::before {
    content: '↺';
    content: '↺' / '';
    display: block;
    font-size: 1.25em;
    line-height: 0.8;
    font-weight: 700;
  }
  .ico-pausa {
    width: 0.8em;
    border-left: 0.28em solid currentColor;
    border-right: 0.28em solid currentColor;
  }
  .ico-seguir {
    width: 0.8em;
    background: currentColor;
    clip-path: polygon(10% 0, 100% 50%, 10% 100%);
  }

  .acciones { display: flex; gap: var(--space-2); margin-left: auto; align-items: center; }

  /* El aviso de versión nueva vive con los demás botones de la barra y solo
     aparece cuando hay algo que hacer. Ocupa sitio en una barra que ya va
     justa, así que el texto es corto y el detalle va en el <small>. */
  .actualizacion { display: flex; align-items: center; }
  /* El principal (base.css), a la medida de la barra: sin el alto de más ni el
     canto, que aquí se lo quitarían al teclado. */
  .actualizacion button {
    white-space: nowrap;
    min-height: var(--target-min);
    padding-inline: var(--space-3);
    box-shadow: none;
  }
  /* El color no es lo que lo distingue: el texto ya dice qué hace. */
  .actualizacion small { font-size: var(--text-xs); opacity: 0.9; }
  .act-texto {
    font-size: var(--text-sm);
    color: var(--fg-muted);
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  /* Sin la marca, la barra cabe en una fila a 1024 y deja sitio al aviso: la
     ventana ya dice cómo se llama la aplicación. Sigue en el árbol. */
  @media (max-width: 1100px) {
    .logo, .actualizacion small {
      position: absolute; width: 1px; height: 1px;
      overflow: hidden; clip-path: inset(50%);
    }
  }

  /* Letra grande: dos filas de barra como mucho. Fuera lo que se repite (la marca,
     las etiquetas de unas métricas que ya llevan su unidad, el relleno de los
     botones), porque cada píxel de aquí se lo quita al teclado. */
  :global(.app.compacta) .logo, :global(.app.compacta) .metricas dt {
    position: absolute; width: 1px; height: 1px;
    overflow: hidden; clip-path: inset(50%);
  }
  :global(.app.compacta) .barra { padding: calc(var(--space-1) / 2) var(--space-2); gap: calc(var(--space-1) / 2) var(--space-2); }
  :global(.app.compacta) .barra button { padding: 0 var(--space-3); }
  /* Dos filas siempre, no «las que quepan»: si dependiera del ancho de las métricas,
     pasar de 100% a 99% cambiaría la barra de altura a mitad de lección. */
  :global(.app.compacta) .barra > :global(.selector) { flex-basis: 45%; }
  :global(.app.compacta) .barra :global(select) { padding-block: 0; }
  :global(.app.compacta) .metricas { gap: var(--space-3); padding-block: 0; }
  :global(.app.compacta) .metricas dd { font-size: var(--text-base); line-height: 1.3; }
  :global(.app.compacta) .btn-intento { gap: var(--space-1); }
  :global(.app.compacta) .actualizacion small {
    position: absolute; width: 1px; height: 1px;
    overflow: hidden; clip-path: inset(50%);
  }

  /* Pantallas bajas: la barra se aprieta para dejarle sitio al teclado. */
  @media (max-height: 620px) {
    .barra { padding: var(--space-1) var(--space-3); }
    .metricas { gap: var(--space-3); }
  }
</style>
