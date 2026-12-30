<script lang="ts">
  /**
   * La marca: una tecla con canto y la rayita en relieve de la F y la J. Es el mismo
   * dibujo que `empaquetado/marca/icono.svg` sin la placa crema, que aquí la pone el
   * papel de la aplicación, y con los colores del tema en vez de los fijos.
   *
   * Decorativa por defecto: casi siempre va junto a la palabra «LibreType», y leerla
   * dos veces estorba. Si va sola, `titulo` le da nombre.
   */
  interface Props {
    /** Alto en rem al 100%; crece con el tamaño de texto. */
    tamano?: number;
    /** Nombre accesible, solo si la marca va sin texto al lado. */
    titulo?: string;
  }
  let { tamano = 2, titulo }: Props = $props();
</script>

<svg
  class="marca"
  viewBox="0 0 328 344"
  style:--marca-tamano={`${tamano}rem`}
  role={titulo ? 'img' : undefined}
  aria-label={titulo}
  aria-hidden={titulo ? undefined : 'true'}
>
  <rect class="canto" width="328" height="344" rx="68" />
  <rect class="cara" width="328" height="296" rx="68" />
  <rect class="canto" x="100" y="204" width="128" height="32" rx="16" />
  <rect class="relieve" x="100" y="194" width="128" height="32" rx="16" />
</svg>

<style>
  .marca {
    display: block;
    flex: none;
    height: calc(var(--marca-tamano) * var(--ui-scale));
    width: auto;
    aspect-ratio: 328 / 344;
  }
  .canto { fill: var(--accent-deep); }
  .cara { fill: var(--accent); }
  .relieve { fill: var(--accent-fg); }

  /* Alto contraste de Windows: con dos colores, la rayita se ve por recorte. */
  @media (forced-colors: active) {
    .cara { fill: CanvasText; }
    .relieve { fill: Canvas; }
  }
</style>
