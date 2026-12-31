<script lang="ts">
  /**
   * La sugerencia de descanso. Va dentro del resultado o de la tarjeta de pausa, nunca
   * sobre la práctica: cuándo toca lo decide `lib/descanso.svelte.ts`.
   *
   * No lleva botón ni se lleva el foco, y no dice cuánto tiempo se lleva ni lo cuenta
   * como algo malo: es una sugerencia, no un control de uso.
   */
  import Icono from './Icono.svelte';

  interface Props {
    id?: string;
  }
  let { id }: Props = $props();
</script>

<p class="recordatorio" {id}>
  <Icono nombre="manos" />
  <span>Buen momento para descansar: suelta las manos y mira algo lejano.</span>
</p>

<style>
  .recordatorio {
    margin: 0;
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-base);
    line-height: 1.35;
    text-align: left;
  }
  .recordatorio > :global(.icono) { flex: none; color: var(--accent-ink); }
</style>
