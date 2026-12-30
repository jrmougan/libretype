<script lang="ts" module>
  /** Lo que se está preguntando antes de tirar un intento empezado. */
  export type Pregunta = 'salir' | 'reiniciar' | 'texto' | null;
</script>

<script lang="ts">
  /**
   * La tarjeta de pausa: todo lo que se puede hacer con un intento a medias, sobre el
   * texto y sin mover nada de sitio. El foco va siempre al botón que no pierde nada,
   * y Esc hace lo mismo que él.
   */
  import Icono from './Icono.svelte';
  import RecordatorioPausa from './RecordatorioPausa.svelte';

  interface Props {
    pregunta: Pregunta;
    /** Toca sugerir un descanso: se dice aquí, y no sobre la práctica. */
    descanso?: boolean;
    onSeguir: () => void;
    /** Pedir empezar de nuevo o salir. Si hay mucho escrito, vuelve aquí como pregunta. */
    onReiniciar: () => void;
    onSalir: () => void;
    /** Contestar que sí a lo que se está preguntando: lo único que tira lo escrito. */
    onConfirmar: () => void;
    onAjustes: () => void;
  }

  let { pregunta, descanso = false, onSeguir, onReiniciar, onSalir, onConfirmar, onAjustes }: Props = $props();

  const TITULOS = { salir: '¿Lo dejamos aquí?', reiniciar: '¿Empezamos de nuevo?', texto: '¿Cambiamos de texto?' };
  /** Con una pregunta delante, lo único que se dice es la pregunta. */
  const sugerencia = $derived(descanso && !pregunta);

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
<div class="tarjeta" role="group" aria-labelledby="pausa-tit" aria-describedby={sugerencia ? 'pausa-desc pausa-descanso' : 'pausa-desc'} onkeydown={alPulsar}>
  <h2 id="pausa-tit">{pregunta ? TITULOS[pregunta] : 'Práctica en pausa'}</h2>
  <p id="pausa-desc">
    {pregunta === 'salir' ? 'Esta práctica no se guardará.'
      : pregunta ? 'Se borrará lo que llevas escrito en esta práctica.'
      : 'Lo que llevas escrito te espera aquí.'}
  </p>
  {#if sugerencia}<RecordatorioPausa id="pausa-descanso" />{/if}
  <!-- Con cada pregunta, botones nuevos: si «Empezar de nuevo» fuera el mismo nodo antes y
       después de preguntar, un doble clic lo pediría y lo confirmaría a la vez. -->
  {#key pregunta}
    <div class="botones">
      <button type="button" class="primario" bind:this={seguro} onclick={onSeguir}>
        <Icono nombre="seguir" />{pregunta ? 'Seguir practicando' : 'Seguir'}
      </button>
      {#if pregunta === 'texto'}
        <button type="button" onclick={onConfirmar}><Icono nombre="texto" />Cambiar de texto</button>
      {:else if pregunta !== 'salir'}
        <button type="button" onclick={pregunta ? onConfirmar : onReiniciar}><Icono nombre="reiniciar" />Empezar de nuevo</button>
      {/if}
      {#if !pregunta}
        <button type="button" onclick={onAjustes}><Icono nombre="ajustes" />Ajustes</button>
      {/if}
      {#if !pregunta || pregunta === 'salir'}
        <button type="button" onclick={pregunta ? onConfirmar : onSalir}><Icono nombre="inicio" />Salir al inicio</button>
      {/if}
    </div>
  {/key}
</div>

<style>
  .tarjeta { display: grid; justify-items: center; gap: var(--space-2); text-align: center; }
  h2 { margin: 0; font-size: var(--text-xl); line-height: 1.2; }
  p { margin: 0; font-size: var(--text-md); font-weight: 400; color: var(--fg-muted); }
  .botones { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-2) var(--space-3); margin-top: var(--space-2); }
  button { display: inline-flex; align-items: center; justify-content: center; gap: var(--space-2); font-size: var(--text-base); }
</style>
