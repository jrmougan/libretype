<script lang="ts" module>
  /** Lo que se está preguntando antes de tirar un intento empezado. */
  export type Pregunta = 'salir' | 'reiniciar' | null;
</script>

<script lang="ts">
  /**
   * La tarjeta de pausa: todo lo que se puede hacer con un intento a medias, sobre el
   * texto y sin mover nada de sitio. El foco va siempre al botón que no pierde nada,
   * y Esc hace lo mismo que él.
   */
  import Icono from './Icono.svelte';

  interface Props {
    pregunta: Pregunta;
    onSeguir: () => void;
    onReiniciar: () => void;
    onAjustes: () => void;
    onSalir: () => void;
  }

  let { pregunta, onSeguir, onReiniciar, onAjustes, onSalir }: Props = $props();

  let seguro = $state<HTMLButtonElement | null>(null);
  $effect(() => {
    // Al abrirse y también al cambiar la pregunta: el botón pulsado ya no está.
    void pregunta;
    seguro?.focus();
  });

  function alPulsar(e: KeyboardEvent): void {
    // Sin la repetición: mantener Esc pausaría y seguiría sin parar.
    if (e.key !== 'Escape' || e.repeat) return;
    e.preventDefault();
    onSeguir();
  }
</script>

<!-- El manejador solo recoge Esc de los botones de dentro: el grupo no es un control. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="tarjeta" role="group" aria-labelledby="pausa-tit" aria-describedby="pausa-desc" onkeydown={alPulsar}>
  <h2 id="pausa-tit">
    {pregunta === 'salir' ? '¿Lo dejamos aquí?' : pregunta === 'reiniciar' ? '¿Empezamos de nuevo?' : 'Ejercicio pausado'}
  </h2>
  <p id="pausa-desc">
    {pregunta === 'salir' ? 'Este intento no se guardará.'
      : pregunta === 'reiniciar' ? 'Se borrará lo que llevas escrito en este intento.'
      : 'Lo que llevas escrito te espera aquí.'}
  </p>
  <div class="botones">
    <button type="button" class="primario" bind:this={seguro} onclick={onSeguir}>
      <Icono nombre="seguir" />{pregunta ? 'Seguir practicando' : 'Seguir'}
    </button>
    {#if pregunta !== 'salir'}
      <button type="button" onclick={onReiniciar}><Icono nombre="reiniciar" />Empezar de nuevo</button>
    {/if}
    {#if !pregunta}
      <button type="button" onclick={onAjustes}><Icono nombre="ajustes" />Ajustes</button>
    {/if}
    {#if pregunta !== 'reiniciar'}
      <button type="button" onclick={onSalir}><Icono nombre="inicio" />Salir al inicio</button>
    {/if}
  </div>
</div>

<style>
  .tarjeta { display: grid; justify-items: center; gap: var(--space-2); text-align: center; }
  h2 { margin: 0; font-size: var(--text-xl); line-height: 1.2; }
  p { margin: 0; font-size: var(--text-md); font-weight: 400; color: var(--fg-muted); }
  .botones { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-2) var(--space-3); margin-top: var(--space-2); }
  button { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2); font-size: var(--text-base); }
</style>
