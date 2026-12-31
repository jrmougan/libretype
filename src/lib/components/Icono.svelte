<script lang="ts" module>
  /** Trazos sobre una rejilla de 24, en `currentColor`. */
  const TRAZOS = {
    inicio: 'M3.5 11.5 12 4l8.5 7.5M6 10v10h12V10M10 20v-6h4v6',
    pausa: 'M8.5 5v14M15.5 5v14',
    seguir: 'M7.5 4.5v15l12-7.5z',
    reiniciar: 'M4.5 5v5h5M5 10a8 8 0 1 1-.6 5',
    ajustes: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 4.5v5M9 14.5v5',
    progreso: 'M4 20h16M7 20v-6M12 20V9M17 20V4',
    hecho: 'M4.5 12.5 10 18 19.5 7',
    candado: 'M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    manos: 'M7 12V6.5a1.5 1.5 0 0 1 3 0V11V4.5a1.5 1.5 0 0 1 3 0V11V5.5a1.5 1.5 0 0 1 3 0V12V8.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7c-3 0-4.5-1.5-6-4l-2.300-3.800a1.5 1.5 0 0 1 2.5-1.700z',
    brujula: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM15.5 8.5l-2 5-5 2 2-5z',
    repasar: 'M12 6.5C10 5 7.5 4.5 4 4.5v13.5c3.5 0 6 .5 8 2 2-1.5 4.5-2 8-2V4.5c-3.5 0-6 .5-8 2zM12 6.5V20',
    soltura: 'M3 9h11a2.75 2.75 0 1 0-2.600-3.600M3 13h15.5a2.75 2.75 0 1 1-2.600 3.600M3 17h7',
    texto: 'M6 3.5h8.5L19 8v12.5H6zM14 3.5V8.5h5M9 12.5h7M9 16.5h5',
    lecciones: 'M4 20l1-4.5L16.5 4 20 7.5 8.5 19zM14 6.5l3.5 3.5',
    cerrar: 'M6 6l12 12M18 6 6 18',
    persona: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.6-4 3.600-6 7.5-6s6.900 2 7.5 6',
  } as const;

  export type NombreIcono = keyof typeof TRAZOS;
</script>

<script lang="ts">
  /**
   * Un icono de trazo. Siempre va al lado de un texto que dice lo mismo: es
   * decorativo, no se anuncia, y ningún control puede llevar solo uno.
   */
  let { nombre }: { nombre: NombreIcono } = $props();
</script>

<svg class="icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
  <path d={TRAZOS[nombre]} />
</svg>

<style>
  /* En `em`: crece con el texto al que acompaña, que ya sale de --ui-scale. */
  .icono {
    flex: none;
    width: 1.25em;
    height: 1.25em;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
</style>
