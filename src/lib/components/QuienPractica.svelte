<script lang="ts">
  /**
   * «¿Quién practica?», al abrir la aplicación cuando hay más de un perfil.
   *
   * Un perfil es un alias: sin contraseña y sin pedir edad, que no hace falta
   * para nada y clasificaría a la persona (ver AGENTS.md, «Tono»). Como no hay
   * contraseña, los perfiles no son privados entre sí, y aquí se dice tal
   * cual: en un equipo compartido cualquiera puede abrir cualquiera.
   */
  import { onMount, tick } from 'svelte';
  import type { Finger } from '../keyboard/layouts';
  import { ALIAS_PRINCIPAL, MAX_ALIAS, PERFIL_PRINCIPAL, type Perfil } from '../storage/almacen';

  interface Props {
    perfiles: readonly Perfil[];
    onElegir: (id: number) => void;
    /** Crea el perfil y entra con él. Lanza con un mensaje legible si no puede. */
    onCrear: (alias: string) => Promise<void>;
  }

  let { perfiles, onElegir, onCrear }: Props = $props();

  /**
   * Una tecla de color para reconocerse de un vistazo, también quien aún no lee. Sale del
   * id, que no cambia al renombrar, y no se guarda nada nuevo. El color no dice nada solo.
   */
  const COLORES: Finger[] = ['l-ring', 'r-middle', 'l-index', 'r-pinky', 'l-middle', 'r-index', 'l-pinky', 'r-ring'];
  const colorDe = (id: number): string => `var(--finger-${COLORES[Math.abs(id) % COLORES.length]})`;
  const inicial = (alias: string): string => ([...alias.trim()][0] ?? '').toLocaleUpperCase('es');

  let lista = $state<HTMLUListElement | null>(null);
  let creando = $state(false);
  let alias = $state('');
  let error = $state('');
  let campo = $state<HTMLInputElement | null>(null);
  let otro = $state<HTMLButtonElement | null>(null);

  // Quien llega con el teclado empieza ya sobre el primer nombre.
  onMount(() => lista?.querySelector('button')?.focus());

  async function crear(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    error = '';
    try {
      await onCrear(alias);
    } catch (err) {
      error = err instanceof Error ? err.message : 'No se pudo crear el perfil.';
      campo?.focus();
    }
  }

  async function abrirFormulario(): Promise<void> {
    creando = true;
    await tick();
    campo?.focus();
  }

  /** «Cancelar» desaparece con el formulario: el foco vuelve al botón que lo abrió. */
  async function cancelar(): Promise<void> {
    creando = false;
    error = '';
    await tick();
    otro?.focus();
  }
</script>

<section class="quien" aria-labelledby="quien-tit">
  <h2 id="quien-tit">¿Quién practica?</h2>
  <p class="intro">Elige tu nombre para seguir donde lo dejaste.</p>

  <ul class="perfiles" bind:this={lista}>
    {#each perfiles as p (p.id)}
      <!-- La inicial va por CSS y escondida: leída, el nombre sería «A Ana». -->
      <li>
        <button type="button" class="perfil" onclick={() => onElegir(p.id)}><span
          class="tecla" aria-hidden="true" data-inicial={inicial(p.alias)} style:--color={colorDe(p.id)}
        ></span><span class="alias">{p.alias}{#if p.id === PERFIL_PRINCIPAL && p.alias === ALIAS_PRINCIPAL}<small>, quien ya practicaba en este equipo</small>{/if}</span></button>
      </li>
    {/each}
  </ul>

  {#if creando}
    <form class="nuevo" onsubmit={crear}>
      <label for="alias-nuevo">Tu nombre o un alias</label>
      <div class="fila">
        <input
          id="alias-nuevo"
          bind:this={campo}
          bind:value={alias}
          maxlength={MAX_ALIAS}
          autocomplete="off"
          aria-describedby={error ? 'alias-error' : undefined}
          aria-invalid={error ? 'true' : undefined}
        />
        <button type="submit" class="primario">Empezar</button>
        <button type="button" onclick={cancelar}>Cancelar</button>
      </div>
      {#if error}<p id="alias-error" class="error" role="alert">{error}</p>{/if}
    </form>
  {:else}
    <button type="button" class="otro" bind:this={otro} onclick={abrirFormulario}>No estoy en la lista</button>
  {/if}

  <p class="nota">
    Los perfiles no tienen contraseña: en este equipo cualquiera puede abrir
    cualquier perfil y ver su progreso. Sirven para que cada persona siga por
    donde iba, no para guardar secretos.
  </p>
</section>

<style>
  /* Una tarjeta centrada, como el resto de pantallas de entrada. */
  .quien {
    display: grid;
    gap: var(--space-4);
    padding: var(--space-6);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-panel);
  }
  h2 { margin: 0; font-size: var(--text-2xl); line-height: 1.2; }
  .intro { margin: 0; font-size: var(--text-md); color: var(--fg-muted); }
  /* Con la letra grande la tarjeta no puede gastar media pantalla en aire. */
  :global(.app.compacta) .quien { padding: var(--space-3) var(--space-4); gap: var(--space-2); }
  :global(.app.compacta) .quien h2 { font-size: var(--text-xl); }
  /* Y los nombres, en tres columnas y no en dos: cada fila de tarjetas cuesta más
     de lo que se gana con su anchura. El objetivo sigue por encima del mínimo. */
  :global(.app.compacta) .perfiles {
    grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(10rem * var(--ui-scale))), 1fr));
    gap: var(--space-2);
  }
  :global(.app.compacta) .perfil { min-height: calc(var(--target-min) * 1.25); padding: var(--space-2) var(--space-3); }
  :global(.app.compacta) .nota { padding-top: var(--space-1); line-height: 1.35; }

  .perfiles {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(14rem * var(--ui-scale))), 1fr));
    gap: var(--space-3);
  }
  /* Botones grandes: se elige con el ratón, el dedo o el teclado, y el
     público incluye a quien tiene menos precisión motora. Cada nombre es una
     tarjeta entera. */
  .perfil {
    width: 100%;
    min-height: calc(var(--target-min) * 1.5);
    font-size: var(--text-lg);
    font-weight: 700;
    text-align: left;
    padding: var(--space-3) var(--space-4);
    border-width: var(--borde-grueso);
    border-radius: var(--radius-card);
    box-shadow: 0 2px 0 var(--border-strong);
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }
  .alias { min-width: 0; overflow-wrap: anywhere; line-height: 1.2; }
  /* «Principal» no es el nombre de nadie: mientras no se cambie, se dice quién es. */
  .alias small { font-size: var(--text-sm); font-weight: 400; }
  .tecla {
    flex: none;
    display: grid;
    place-items: center;
    width: calc(2.75rem * var(--ui-scale));
    height: calc(2.75rem * var(--ui-scale));
    background: var(--color);
    color: var(--on-finger);
    border-radius: var(--radius);
    box-shadow: 0 3px 0 var(--scrim), 0 3px 0 var(--color);
    font-family: var(--font-key);
    font-size: var(--text-cifra);
    line-height: 1;
  }
  .tecla::before { content: attr(data-inicial); }
  :global(.app.compacta) .tecla { width: calc(1.75rem * var(--ui-scale)); height: calc(1.75rem * var(--ui-scale)); font-size: var(--text-base); }
  @media (forced-colors: active) { .tecla { border: 2px solid CanvasText; box-shadow: none; } }
  .perfil:hover:not(:disabled) { background: var(--accent-soft); border-color: var(--accent); }
  .otro { justify-self: start; }

  /* En una ventana baja, seis nombres tienen que caber sin desplazarse. */
  @media (max-height: 700px) {
    .quien { padding: var(--space-4); gap: var(--space-2); }
    h2 { font-size: var(--text-xl); }
    .perfil { min-height: calc(var(--target-min) * 1.25); padding-block: var(--space-2); }
  }
  :global(.app.compacta) .intro { font-size: var(--text-base); line-height: 1.3; }

  .nuevo { display: grid; gap: var(--space-2); }
  .nuevo label { font-weight: 700; }
  .fila { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
  input { flex: 1 1 calc(14rem * var(--ui-scale)); min-width: 0; font-size: var(--text-lg); }
  .error { margin: 0; font-size: var(--text-sm); color: var(--error); overflow-wrap: anywhere; }
  .nota {
    margin: 0;
    padding-top: var(--space-3);
    border-top: 1px solid var(--border);
    font-size: var(--text-sm);
    color: var(--fg-muted);
  }
</style>
