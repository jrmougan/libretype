<script lang="ts" module>
  /**
   * Los acentos sueltos, que en la fuente son una mota pegada arriba del renglón.
   *
   * - `veces`: cuánto se agrandan sobre el rótulo de su tecla. Cada uno lo suyo, para que
   *   lo dibujado ocupe parecido: la tilde mide 0,2 em de ancho y el circunflejo, 0,5.
   * - `centro`: a qué altura sobre el renglón cae el centro de lo dibujado, en em.
   *
   * Medido en Atkinson Hyperlegible Mono, que es siempre la de las teclas (`--font-key`).
   */
  export const ACENTOS: Readonly<Record<string, { veces: number; centro: number }>> = {
    '´': { veces: 3.4, centro: 0.645 },
    '`': { veces: 3.4, centro: 0.645 },
    '¨': { veces: 3.4, centro: 0.645 },
    '^': { veces: 2, centro: 0.484 },
  };
</script>

<script lang="ts">
  /**
   * Lo que lleva escrito una tecla dibujada en HTML (Inicio, el camino, la pista y las
   * teclas ganadas). Un acento suelto va grande y centrado; lo demás, tal cual.
   *
   * El acento no ocupa sitio: se pinta desde el centro de una caja de 0 por 0, y así
   * agrandarlo no ensancha la tecla ni mueve a sus vecinas.
   */
  let { texto }: { texto: string } = $props();
  const acento = $derived(ACENTOS[texto]);
</script>

{#if acento}<span class="acento" style:--veces={acento.veces} style:--centro={acento.centro}><span>{texto}</span></span>{:else}{texto}{/if}

<style>
  .acento {
    display: inline-grid;
    place-content: center;
    width: 0;
    height: 0;
    vertical-align: middle;
    line-height: 0;
  }
  /* Con el renglón a cero, la línea base queda 0,334 em por debajo del centro: es la mitad
     de lo que la fuente sube menos lo que baja (0,984 y 0,316). */
  .acento > span {
    /* `--ajuste-acento`: donde el rótulo es muy grande para su tecla, el acento crece menos. */
    font-size: calc(1em * var(--veces) * var(--ajuste-acento, 1));
    transform: translateY(calc(1em * (var(--centro) - 0.334)));
  }
</style>
