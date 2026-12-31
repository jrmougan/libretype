<script lang="ts">
  /**
   * El panel superpuesto de Ajustes, Progreso y «Tus lecciones»: el diálogo, su
   * cabecera, y todo lo que tiene que ver con cerrarse y con el foco. Lo de dentro
   * es de quien lo usa.
   *
   * El diálogo nativo lleva el foco al primer control, mantiene Tab dentro y hace
   * inerte el fondo. Al cerrarlo devuelve el foco a quien lo abrió.
   */
  import type { Snippet } from 'svelte';
  import Icono from './Icono.svelte';

  interface Props {
    /** Nombre corto para el lector de pantalla; el título puede llevar el perfil. */
    etiqueta: string;
    titulo: string;
    ancho?: 'normal' | 'ajustes' | 'lecciones';
    /** Mientras algo no puede quedarse a medias, no se cierra de ninguna manera. */
    bloqueado?: boolean;
    /** `false` si hay algo sin guardar por lo que preguntar antes. */
    sePuedeCerrar?: () => boolean;
    onCerrar: () => void;
    children: Snippet;
  }

  let {
    etiqueta, titulo, ancho = 'normal', bloqueado = false, sePuedeCerrar = () => true, onCerrar, children,
  }: Props = $props();

  let dialogo = $state<HTMLDialogElement | null>(null);
  let cabecera = $state<HTMLElement | null>(null);
  let cuerpo = $state<HTMLElement | null>(null);
  /** Lo estamos cerrando nosotros: el `close` que llega después no hay que atenderlo. */
  let cerrando = false;

  function abrir(d: HTMLDialogElement): { destroy: () => void } {
    d.showModal();
    return { destroy: () => { cerrando = true; d.close(); } };
  }

  /**
   * Cierra ya, antes de que se desmonte. Hace falta cuando lo de debajo cambia a la
   * vez: WebKit devuelve el foco al cerrar y, si el campo anterior ya no existe, lo
   * manda al documento.
   */
  export function cerrar(): void {
    cerrando = true;
    dialogo?.close();
  }

  /** Para cuando cambia lo de dentro sin cerrarlo: el botón pulsado se ha ido. */
  export function enfocarTitulo(): void {
    cabecera?.focus();
  }

  /** Al abrir, el foco está en el título, que no se desplaza: AvPág no haría nada. */
  function alPulsar(e: KeyboardEvent): void {
    if (!cuerpo || cuerpo.contains(e.target as Node) || (e.key !== 'PageDown' && e.key !== 'PageUp')) return;
    e.preventDefault();
    cuerpo.scrollTop += (e.key === 'PageDown' ? 0.9 : -0.9) * cuerpo.clientHeight;
  }

  function pedirCierre(): void {
    if (!bloqueado && sePuedeCerrar()) onCerrar();
  }

  /**
   * Chromium, y con él WebView2, deja de avisar con `cancel` tras varios Escape y
   * cierra el diálogo por su cuenta. Sin esto, el panel seguiría abierto en un diálogo
   * que ya no es modal: fondo sin inertizar, Tab fuera y Escape sin efecto.
   */
  function alCerrarse(): void {
    if (cerrando || !dialogo || dialogo.open) return;
    if (bloqueado || !sePuedeCerrar()) dialogo.showModal();
    else onCerrar();
  }
</script>

<!-- El <dialog> ocupa la ventana y pinta el velo; la caja va centrada encima. Así el
     velo no depende de que ::backdrop herede los tokens. -->
<dialog
  id="panel-dialogo"
  class="panel"
  bind:this={dialogo}
  use:abrir
  aria-label={etiqueta}
  oncancel={(e) => { e.preventDefault(); pedirCierre(); }}
  onclose={alCerrarse}
  onkeydown={alPulsar}
>
  <div class="panel-caja caja-{ancho}">
    <div class="panel-cab">
      <h2 tabindex="-1" bind:this={cabecera}>{titulo}</h2>
      <button onclick={pedirCierre} disabled={bloqueado}><Icono nombre="cerrar" />Cerrar</button>
    </div>
    <div class="panel-cuerpo" bind:this={cuerpo}>
      {@render children()}
    </div>
  </div>
</dialog>

<style>
  /* --- Panel superpuesto -------------------------------------------------
   * El <dialog> ocupa la ventana y pinta el velo (--scrim), y la caja va
   * centrada encima, igual que el diálogo de resultado. El velo va en el propio
   * diálogo y no en ::backdrop porque este no hereda los tokens en todos los
   * WebKit que soportamos. */
  dialog {
    color: var(--fg);
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
  }
  dialog::backdrop { background: transparent; }
  .panel {
    position: fixed; inset: 0;
    width: 100%; height: 100%;
    display: grid; place-items: center;
    /* Con la fila sin tope, la rejilla medía lo que el contenido entero y el alto
       máximo de la caja se calculaba sobre eso: AvPág desplazaba el propio diálogo y
       se llevaba el título y «Cerrar». `clip` y no `hidden`, como en `.app`: una caja
       con `hidden` se sigue moviendo por programa. */
    grid-template-rows: minmax(0, 1fr);
    overflow: hidden;
    overflow: clip;
    background: var(--scrim);
    padding: var(--space-4);
  }

  /* El ancho va en función de `--ui-scale`, como la letra: fijo, al 200% cabían
     dos palabras por línea y el panel de progreso medía casi 8000px de alto. */
  .panel-caja {
    width: min(calc(60rem * var(--ui-scale)), 100%);
    max-height: 100%;
    min-height: 0;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    overflow: hidden;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-panel);
    box-shadow: var(--shadow-panel);
  }
  /* Ajustes va en dos columnas al 100% (una con la letra grande). */
  /* Y de alto fijo: cada sección mide lo suyo, y si la caja la siguiera, las pestañas y
     «Cerrar» se moverían bajo el puntero al cambiar. Lo que se desplaza es el contenido. */
  .panel-caja.caja-ajustes {
    width: min(calc(65rem * var(--ui-scale)), 100%);
    height: min(calc(52rem * var(--ui-scale)), 100%);
  }
  .panel-caja.caja-lecciones { width: min(calc(44rem * var(--ui-scale)), 100%); }
  .panel-cab {
    display: flex; align-items: center; justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-4) var(--space-6);
    border-bottom: 1px solid var(--border);
  }
  .panel-cab h2 { margin: 0; font-size: var(--text-panel); line-height: 1.2; min-width: 0; overflow-wrap: anywhere; }
  /* El foco pasa por el título para que se lea, pero no es un control: recuadrado parecía
     un campo de texto. */
  .panel-cab h2:focus { outline: none; }
  .panel-cab button { flex: none; display: inline-flex; align-items: center; gap: var(--space-2); }
  /* El panel sí se desplaza por dentro: es lo que evita que lo haga la página. */
  .panel-cuerpo {
    /* La referencia de lo que va en `absolute` dentro (los `.sr-only` de las tablas):
       sin ella cuelgan del diálogo y lo hacen medir lo que el contenido entero. */
    position: relative;
    min-height: 0;
    overflow-y: auto;
    padding: var(--space-4) var(--space-6) var(--space-6);
    display: grid;
    gap: var(--space-6);
    align-content: start;
  }
  :global(.app.compacta) .panel { padding: var(--space-2); }
  :global(.app.compacta) .panel-cab { padding: var(--space-2) var(--space-4); }
  :global(.app.compacta) .panel-cuerpo { padding: var(--space-3) var(--space-4) var(--space-4); }
  @media (forced-colors: active) {
    .panel-caja { border-color: CanvasText; }
  }
</style>
