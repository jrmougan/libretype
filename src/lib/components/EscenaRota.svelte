<script lang="ts">
  /**
   * Lo que se enseña si la escena no se puede pintar, en lugar de una ventana en
   * blanco. No dice qué ha pasado por dentro, que a quien practica no le sirve: dice
   * que lo guardado sigue ahí y da dos salidas.
   */
  import { onMount } from 'svelte';
  import Icono from './Icono.svelte';

  interface Props {
    onInicio: () => void;
    /** Guarda la copia y devuelve dónde ha quedado, o `null` si no se sabe. */
    onGuardarCopia: () => Promise<string | null>;
  }

  let { onInicio, onGuardarCopia }: Props = $props();

  let volver = $state<HTMLButtonElement | null>(null);
  let mensaje = $state('');
  onMount(() => volver?.focus());

  async function guardar(): Promise<void> {
    mensaje = '';
    try {
      const ruta = await onGuardarCopia();
      mensaje = ruta ? `Copia guardada en ${ruta}` : 'Copia guardada en tu carpeta de descargas.';
    } catch (err) {
      console.warn('[libretype] no se pudo guardar la copia:', err);
      mensaje = 'No se ha podido guardar la copia. Tu progreso sigue en este equipo.';
    }
  }
</script>

<section class="rota superficie" aria-labelledby="rota-tit">
  <h2 id="rota-tit">Algo ha fallado</h2>
  <p>Lo que ya estaba guardado sigue aquí.</p>
  <div class="botones">
    <button type="button" class="primario" bind:this={volver} onclick={onInicio}><Icono nombre="inicio" />Volver al inicio</button>
    <button type="button" onclick={() => void guardar()}>Guardar una copia</button>
  </div>
  <p class="mensaje" role="status">{mensaje}</p>
</section>

<style>
  .rota {
    align-self: safe center;
    justify-self: center;
    width: min(calc(38rem * var(--ui-scale)), 100%);
    display: grid;
    gap: var(--space-3);
    padding: var(--space-6);
  }
  h2 { margin: 0; font-size: var(--text-xl); line-height: 1.2; }
  p { margin: 0; font-size: var(--text-md); overflow-wrap: anywhere; }
  .botones { display: flex; flex-wrap: wrap; gap: var(--space-3); }
  button { display: inline-flex; align-items: center; gap: var(--space-2); }
  .mensaje:empty { display: none; }
</style>
