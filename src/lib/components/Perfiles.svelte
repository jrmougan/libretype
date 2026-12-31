<script lang="ts">
  /**
   * Gestión de perfiles: crear, cambiar de nombre, borrar y cambiar de perfil.
   *
   * Un perfil es de quién es el progreso. Las preferencias (tamaño, tema, tono) no
   * van por perfil: son de este equipo y esta pantalla.
   *
   * Borrar pide confirmación con el nombre y lo que se pierde, y no se puede
   * borrar el primer perfil (es el dueño de lo que había antes de que
   * existieran perfiles); sí se puede renombrar y vaciar.
   */
  import { tick } from 'svelte';
  import { ALIAS_PRINCIPAL, MAX_ALIAS, PERFIL_PRINCIPAL, type Perfil } from '../storage/almacen';

  interface Props {
    perfiles: readonly Perfil[];
    activo: number;
    onCambiar: (id: number) => void;
    onCrear: (alias: string) => Promise<void>;
    onRenombrar: (id: number, alias: string) => Promise<void>;
    onBorrar: (id: number) => Promise<void>;
  }

  let { perfiles, activo, onCambiar, onCrear, onRenombrar, onBorrar }: Props = $props();

  let nuevo = $state('');
  let editando = $state<number | null>(null);
  let aliasEditado = $state('');
  /** Se está pidiendo el nombre de quien practicaba antes de que hubiera nadie más. */
  let pidiendoNombre = $state(false);
  let borrando = $state<Perfil | null>(null);
  let error = $state('');
  let aviso = $state('');
  let contenedor = $state<HTMLElement | null>(null);

  const mensaje = (err: unknown) => (err instanceof Error ? err.message : 'No se pudo completar.');

  async function enfocar(selector: string): Promise<void> {
    await tick();
    contenedor?.querySelector<HTMLElement>(selector)?.focus();
  }

  async function crear(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    error = '';
    aviso = '';
    try {
      await onCrear(nuevo);
      aviso = `Perfil «${nuevo.trim()}» creado.`;
      nuevo = '';
      pedirNombreDelPrimero();
    } catch (err) {
      error = mensaje(err);
    }
  }

  /**
   * El primer perfil se llama «Principal» sin que nadie lo haya elegido. Con otra persona
   * al lado, al abrir se pregunta «¿Quién practica?», y quien ya practicaba no se reconoce
   * en ese nombre: crea uno nuevo y parece que ha perdido lo suyo.
   */
  function pedirNombreDelPrimero(): void {
    const primero = perfiles.find((p) => p.id === PERFIL_PRINCIPAL);
    if (primero?.alias !== ALIAS_PRINCIPAL) return;
    empezarEdicion(primero);
    aliasEditado = '';
    pidiendoNombre = true;
  }

  function empezarEdicion(p: Perfil): void {
    pidiendoNombre = false;
    editando = p.id;
    aliasEditado = p.alias;
    error = '';
    void enfocar('#alias-editado');
  }

  async function guardarEdicion(e: SubmitEvent): Promise<void> {
    e.preventDefault();
    if (editando === null) return;
    const id = editando;
    error = '';
    try {
      await onRenombrar(id, aliasEditado);
      editando = null;
      aviso = 'Nombre cambiado.';
      void enfocar(`[data-perfil="${id}"] .renombrar`);
    } catch (err) {
      error = mensaje(err);
    }
  }

  function pedirBorrado(p: Perfil): void {
    borrando = p;
    error = '';
    void enfocar('.confirmar-borrado .cancelar');
  }

  /** El botón pulsado se va con la confirmación: el foco vuelve a quien la pidió. */
  function cancelarBorrado(): void {
    const id = borrando?.id;
    borrando = null;
    void enfocar(`[data-perfil="${id}"] .borrar`);
  }

  async function confirmarBorrado(): Promise<void> {
    if (!borrando) return;
    const alias = borrando.alias;
    try {
      await onBorrar(borrando.id);
      aviso = `Perfil «${alias}» borrado.`;
      borrando = null;
      void enfocar('#alias-nuevo-perfil');
    } catch (err) {
      error = mensaje(err);
    }
  }
  /** Escape contesta que no a la pregunta, y no cierra el panel. Ver `DatosYPersonas`. */
  function alPulsar(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || e.defaultPrevented || !borrando) return;
    e.preventDefault();
    cancelarBorrado();
  }
</script>

<svelte:window onkeydown={alPulsar} />

<section class="perfiles" aria-labelledby="perfiles-tit" bind:this={contenedor}>
  <h3 id="perfiles-tit">Quién practica en este equipo</h3>
  <div class="fila ayuda">
    <p class="nota">Cada perfil lleva su progreso. No tienen contraseña: cualquiera puede abrir los demás.</p>
    <details>
      <summary>Más información</summary>
      <p class="nota">
        Cada perfil lleva también sus teclas aprendidas y sus lecciones. El tamaño de la
        letra, el tema y los demás ajustes son del equipo y valen para todos.
      </p>
    </details>
  </div>

  <ul class="lista">
    {#each perfiles as p (p.id)}
      <li data-perfil={p.id} class:activo={p.id === activo}>
        {#if editando === p.id}
          <form class="fila" onsubmit={guardarEdicion}>
            <label class="sr-only" for="alias-editado">Nuevo nombre para {p.alias}</label>
            {#if pidiendoNombre}
              <p class="pregunta" id="alias-pregunta">¿Y quién practicaba hasta ahora? Pon su nombre, para reconocerlo al abrir.</p>
            {/if}
            <input id="alias-editado" bind:value={aliasEditado} maxlength={MAX_ALIAS} autocomplete="off"
              aria-describedby={pidiendoNombre ? 'alias-pregunta' : undefined} />
            <button type="submit">Guardar</button>
            <button type="button" onclick={() => { editando = null; void enfocar(`[data-perfil="${p.id}"] .renombrar`); }}>Cancelar</button>
          </form>
        {:else}
          <span class="alias">
            {p.alias}
            {#if p.id === activo}<small>· practicando ahora</small>{/if}
          </span>
          <span class="botones">
            {#if p.id !== activo}
              <button type="button" onclick={() => onCambiar(p.id)}>
                Practicar <span class="sr-only">como {p.alias}</span>
              </button>
            {/if}
            <button type="button" class="renombrar" onclick={() => empezarEdicion(p)}>
              Cambiar nombre <span class="sr-only">de {p.alias}</span>
            </button>
            {#if p.id !== PERFIL_PRINCIPAL}
              <button type="button" class="borrar" onclick={() => pedirBorrado(p)}>
                Borrar <span class="sr-only">el perfil de {p.alias}</span>
              </button>
            {/if}
          </span>
        {/if}
      </li>
    {/each}
  </ul>

  {#if borrando}
    <div class="confirmar-borrado" role="group" aria-labelledby="borrar-tit">
      <p id="borrar-tit">
        ¿Borrar el perfil «{borrando.alias}» y todo lo suyo? Se pierden sus
        prácticas, sus teclas aprendidas y sus lecciones, y no se puede deshacer.
        Si quieres conservarlo, practica con ese perfil y exporta antes una
        copia de seguridad.
      </p>
      <div class="fila">
        <button type="button" class="peligro" onclick={confirmarBorrado}>
          Sí, borrar el perfil de {borrando.alias}
        </button>
        <button type="button" class="cancelar" onclick={cancelarBorrado}>Cancelar</button>
      </div>
    </div>
  {/if}

  <form class="fila" onsubmit={crear}>
    <label for="alias-nuevo-perfil">Añadir a otra persona</label>
    <input
      id="alias-nuevo-perfil"
      bind:value={nuevo}
      maxlength={MAX_ALIAS}
      autocomplete="off"
      placeholder="Nombre o alias"
    />
    <button type="submit">Añadir perfil</button>
  </form>

  {#if error}<p class="error" role="alert">{error}</p>{/if}
  <p class="sr-only" role="status">{aviso}</p>
</section>

<style>
  /* Bloque de «Este equipo», como los demás campos de Ajustes. */
  .perfiles {
    display: grid;
    gap: var(--space-2);
    padding-bottom: var(--space-4);
    border-bottom: 1px solid var(--border);
  }
  h3 { margin: 0; font-size: var(--text-base); font-weight: 700; }
  .nota { margin: 0; font-size: var(--text-sm); color: var(--fg-muted); }
  /* Plegada comparte fila; abierta necesita el ancho entero. */
  .ayuda details[open] { flex-basis: 100%; }
  .ayuda { margin-block: calc(-1 * var(--space-2)); }

  .lista { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2); }
  .lista li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-4);
    border: 1px solid var(--border);
    border-radius: var(--radius-card);
    background: var(--surface);
  }
  /* El perfil activo no se distingue solo por color: lleva el texto
     «practicando ahora» y un borde más grueso. */
  .lista li.activo {
    border: var(--borde-grueso) solid var(--accent);
    background: var(--accent-soft);
  }
  .activo .alias small { color: var(--fg); }
  .alias { font-weight: 700; overflow-wrap: anywhere; min-width: 0; }
  .alias small { font-size: var(--text-sm); font-weight: 400; color: var(--fg-muted); }
  .botones, .fila { display: flex; flex-wrap: wrap; gap: var(--space-2); align-items: center; }
  label { font-weight: 700; }
  .pregunta { flex-basis: 100%; margin: 0; }
  input { flex: 1 1 12rem; min-width: 0; }

  .confirmar-borrado {
    display: grid;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border: var(--borde-grueso) solid var(--error);
    border-radius: var(--radius-card);
    background: var(--error-bg);
  }
  .confirmar-borrado p { margin: 0; overflow-wrap: anywhere; }
  .error { margin: 0; font-size: var(--text-sm); color: var(--error); overflow-wrap: anywhere; }
</style>
