<script lang="ts" module>
  import type { ResumenCopia } from '../storage/almacen';

  /** «Copia de Carmen: 42 prácticas, la última del 12 de diciembre.» El año, solo si no es este. */
  export function frasePara(r: ResumenCopia, hoy = new Date()): string {
    const quien = r.alias ? `Copia de ${r.alias}` : 'Copia sin nombre';
    const partes = [r.sesiones === 0 ? 'sin ninguna práctica' : `${r.sesiones} ${r.sesiones === 1 ? 'práctica' : 'prácticas'}`];
    if (r.ultimaSesion) {
      const d = new Date(r.ultimaSesion);
      const fecha = d.toLocaleDateString('es-ES', {
        day: 'numeric', month: 'long', ...(d.getFullYear() === hoy.getFullYear() ? {} : { year: 'numeric' }),
      });
      partes.push(r.sesiones === 1 ? `del ${fecha}` : `la última del ${fecha}`);
    }
    const propias = r.leccionesPropias === 0 ? ''
      : ` Trae también ${r.leccionesPropias === 1 ? 'una lección propia' : `${r.leccionesPropias} lecciones propias`}.`;
    return `${quien}: ${partes.join(', ')}.${propias}`;
  }
</script>

<script lang="ts">
  /**
   * De quién es el progreso de este equipo y qué se hace con él: personas, copias de
   * seguridad, borrado e informe del docente. Vive en Ajustes, en «Este equipo», y no
   * en Progreso: allí se va a ver cómo se avanza, y esto son gestiones de una vez.
   *
   * - De un fichero se dice qué es en cuanto se elige. Preguntar si se sustituye el
   *   progreso por algo que luego no se podía leer asustaba para nada.
   * - Escape cierra la pregunta que haya abierta, no el panel entero.
   */
  import { tick } from 'svelte';
  import type { EstadoTecla } from '../keyboard/dominio';
  import { guardarFichero } from '../ficheros';
  import { LIMITES } from '../lecciones/personalizadas';
  import {
    resumirCopia, type ModoImportacion, type Perfil, type ResultadoRestauracion,
  } from '../storage/almacen';
  import { aliasParaFichero } from '../storage/informe';
  import type { Sesion } from '../storage/progreso';
  import Informe from './Informe.svelte';
  import Perfiles from './Perfiles.svelte';

  interface Props {
    sesiones: readonly Sesion[];
    teclas: ReadonlyMap<string, EstadoTecla>;
    perfiles: readonly Perfil[];
    activo: number;
    /** 'local' avisa de que el progreso no está en la base de datos. */
    tipoAlmacen: 'sqlite' | 'local';
    /** Con SQLite caído los perfiles de verdad no se pueden leer: no se gestionan. */
    errorAlmacen?: boolean;
    onCambiarPerfil: (id: number) => void;
    onCrearPerfil: (alias: string) => Promise<void>;
    onRenombrarPerfil: (id: number, alias: string) => Promise<void>;
    onBorrarPerfil: (id: number) => Promise<void>;
    onExportar: () => Promise<string>;
    onImportar: (json: string, modo: ModoImportacion) => Promise<ResultadoRestauracion | void>;
    /** Rechaza si no se ha podido. Si va bien, quien lo monta lleva el foco al título. */
    onBorrar: () => Promise<void>;
  }

  let {
    sesiones, teclas, perfiles, activo, tipoAlmacen, errorAlmacen = false,
    onCambiarPerfil, onCrearPerfil, onRenombrarPerfil, onBorrarPerfil, onExportar, onImportar, onBorrar,
  }: Props = $props();

  const alias = $derived(perfiles.find((p) => p.id === activo)?.alias ?? '');

  type Mensaje = { tipo: 'exito' | 'error' | 'curso'; texto: string } | null;
  let mensajeCopia = $state<Mensaje>(null);
  let mensajeBorrado = $state<Mensaje>(null);
  let pendiente = $state<{ json: string; frase: string } | null>(null);
  let confirmando = $state(false);
  /**
   * Las personas mayores suelen hacer doble clic, y restaurar no es instantáneo.
   * Una sola a la vez, y nada de lo que hay alrededor responde mientras dura.
   */
  let ocupado = $state(false);
  let inputArchivo = $state<HTMLInputElement | null>(null);
  let raiz = $state<HTMLElement | null>(null);

  const motivo = (err: unknown, sino: string): string => (err instanceof Error ? err.message : sino);

  /** El botón pulsado desaparece al preguntar o al contestar: hay que decir adónde va el foco. */
  async function enfocar(selector: string): Promise<void> {
    await tick();
    raiz?.querySelector<HTMLElement>(selector)?.focus();
  }

  async function exportar(): Promise<void> {
    mensajeCopia = null;
    try {
      const json = await onExportar();
      if (!json) throw new Error('El progreso aún no está disponible. Prueba de nuevo en un momento.');
      // Con una sola persona el alias no distingue nada; con varias, evita confundir copias.
      const quien = perfiles.length > 1 ? aliasParaFichero(alias) : '';
      const nombre = `libretype-progreso-${quien ? `${quien}-` : ''}${new Date().toISOString().slice(0, 10)}.json`;
      const { ruta } = await guardarFichero(nombre, json);
      mensajeCopia = {
        tipo: 'exito',
        texto: ruta ? `Copia de seguridad guardada en ${ruta}` : 'Copia de seguridad exportada correctamente.',
      };
    } catch (err) {
      mensajeCopia = { tipo: 'error', texto: motivo(err, 'No se ha podido exportar la copia de seguridad.') };
    }
  }

  async function elegirFichero(e: Event): Promise<void> {
    const input = e.currentTarget as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo || ocupado) return;
    mensajeCopia = null;
    pendiente = null;
    try {
      if (archivo.size > LIMITES.copiaBytes) {
        throw new Error('Ese fichero es demasiado grande para ser una copia de seguridad de LibreType.');
      }
      const json = await archivo.text().catch(() => { throw new Error('No se ha podido leer ese fichero.'); });
      pendiente = { json, frase: frasePara(resumirCopia(json)) };
      void enfocar('.confirmacion .cancelar');
    } catch (err) {
      mensajeCopia = { tipo: 'error', texto: motivo(err, 'No se ha podido leer ese fichero.') };
    } finally {
      // Vacío, elegir otra vez el mismo fichero vuelve a avisar.
      input.value = '';
    }
  }

  function cancelarImportar(): void {
    pendiente = null;
    void enfocar('.importar');
  }

  function contarImportacion(modo: ModoImportacion, r: ResultadoRestauracion | void): string {
    const nuevas = r?.sesionesNuevas;
    const fuera = r?.leccionesSinSitio ?? 0;
    const base = modo === 'sustituir' ? 'Copia de seguridad importada con éxito.'
      : 'Copia combinada con lo que tenías.' + (nuevas === undefined ? ''
        : nuevas === 0 ? ' No traía ninguna práctica que no estuviera ya.'
        : nuevas === 1 ? ' Se ha añadido una práctica.' : ` Se han añadido ${nuevas} prácticas.`);
    return fuera === 0 ? base
      : `${base} ${fuera === 1 ? 'Una lección no ha cabido' : `${fuera} lecciones no han cabido`}, porque el límite son ${LIMITES.lecciones}. Si borras alguna y la importas otra vez, entrarán.`;
  }

  async function importar(modo: ModoImportacion): Promise<void> {
    if (!pendiente || ocupado) return;
    ocupado = true;
    mensajeBorrado = null;
    mensajeCopia = { tipo: 'curso', texto: 'Importando la copia de seguridad…' };
    try {
      mensajeCopia = { tipo: 'exito', texto: contarImportacion(modo, await onImportar(pendiente.json, modo)) };
    } catch (err) {
      mensajeCopia = { tipo: 'error', texto: motivo(err, 'No se ha podido importar la copia de seguridad.') };
    } finally {
      ocupado = false;
      pendiente = null;
      void enfocar('.importar');
    }
  }

  function pedirBorrado(): void {
    mensajeBorrado = null;
    confirmando = true;
    void enfocar('.borrar .cancelar');
  }

  function cancelarBorrado(): void {
    confirmando = false;
    void enfocar('.borrar .pedir');
  }

  async function borrar(): Promise<void> {
    if (ocupado) return;
    ocupado = true;
    try {
      await onBorrar();
      mensajeCopia = null;
      mensajeBorrado = { tipo: 'exito', texto: 'Progreso borrado. Tus lecciones siguen aquí.' };
    } catch (err) {
      console.warn('[libretype] no se pudo borrar el progreso:', err);
      mensajeBorrado = {
        tipo: 'error',
        texto: 'No se ha podido borrar todo el progreso. Lo que ves en Progreso es lo que sigue guardado; puedes volver a intentarlo.',
      };
      void enfocar('.borrar .pedir');
    } finally {
      ocupado = false;
      confirmando = false;
    }
  }

  /**
   * En la ventana y no en la pregunta: el foco puede estar en cualquier otro sitio del
   * panel. Cancelar la tecla es lo que evita que el diálogo se cierre también.
   */
  function alPulsar(e: KeyboardEvent): void {
    if (e.key !== 'Escape' || e.defaultPrevented || !(pendiente || confirmando)) return;
    e.preventDefault();
    if (ocupado) return;
    if (confirmando) cancelarBorrado();
    else cancelarImportar();
  }
</script>

<svelte:window onkeydown={alPulsar} />

<!-- Siempre en el DOM las dos: un lector solo anuncia una región que ya existía. -->
{#snippet avisos(m: Mensaje)}
  <div role="status">
    {#if m && m.tipo !== 'error'}<p class="aviso" class:exito={m.tipo === 'exito'}>{m.texto}</p>{/if}
  </div>
  <div role="alert">
    {#if m?.tipo === 'error'}<p class="aviso error">{m.texto}</p>{/if}
  </div>
{/snippet}

<div class="datos" bind:this={raiz}>
  {#if errorAlmacen}
    <p class="aviso error">
      No se ha podido abrir la base de datos de este equipo. Hasta que se pueda no se
      gestionan las personas, y lo que practiques se guarda aparte.
    </p>
  {:else if perfiles.length > 0}
    <Perfiles
      {perfiles}
      {activo}
      onCambiar={onCambiarPerfil}
      onCrear={onCrearPerfil}
      onRenombrar={onRenombrarPerfil}
      onBorrar={onBorrarPerfil}
    />
  {/if}

  <section class="bloque copias" aria-labelledby="copias-tit">
    <h3 id="copias-tit">Copias de seguridad</h3>
    <p class="nota">Guarda {perfiles.length > 1 && alias ? `el progreso de ${alias}` : 'tu progreso'} en un fichero, o trae el de otro equipo.</p>
    <div class="botones">
      <button type="button" disabled={sesiones.length === 0 || ocupado} onclick={exportar}>Exportar copia de seguridad</button>
      <button type="button" class="importar" disabled={ocupado} onclick={() => inputArchivo?.click()}>Importar copia de seguridad</button>
      <input
        bind:this={inputArchivo}
        type="file"
        accept=".json,application/json"
        class="sr-only"
        tabindex="-1"
        aria-hidden="true"
        onchange={elegirFichero}
      />
    </div>
    {#if pendiente}
      <div class="confirmacion" role="group" aria-labelledby="copia-frase" aria-describedby="copia-que">
        <p id="copia-frase"><strong>{pendiente.frase}</strong></p>
        <p id="copia-que">
          «Combinar» la junta con lo que ya hay, sin perder ni repetir nada. «Sustituir»
          borra lo que hay ahora y deja solo la copia.
        </p>
        <div class="botones">
          <button type="button" class="primario" disabled={ocupado} onclick={() => importar('combinar')}>Combinar</button>
          <button type="button" disabled={ocupado} onclick={() => importar('sustituir')}>Sustituir lo que hay</button>
          <button type="button" class="cancelar" disabled={ocupado} onclick={cancelarImportar}>Cancelar</button>
        </div>
      </div>
    {/if}
    {@render avisos(mensajeCopia)}
    {#if tipoAlmacen === 'local' && !errorAlmacen}
      <p class="nota">
        Tu progreso se guarda en este navegador. En la aplicación de escritorio va a
        una base de datos en tu equipo.
      </p>
    {/if}
  </section>

  <section class="bloque borrar" aria-labelledby="borrar-progreso-tit">
    <h3 id="borrar-progreso-tit">Empezar de cero</h3>
    {#if sesiones.length === 0}
      {#if !mensajeBorrado}<p class="nota">No hay ningún progreso guardado que borrar.</p>{/if}
    {:else if confirmando}
      <div class="confirmacion" role="group" aria-labelledby="borrar-que">
        <p id="borrar-que">
          ¿Seguro? Se borra {perfiles.length > 1 && alias ? `todo el historial de ${alias}` : 'todo el historial'} y
          no se puede deshacer. Las lecciones que hayas escrito se conservan.
        </p>
        <div class="botones">
          <button type="button" class="cancelar" disabled={ocupado} onclick={cancelarBorrado}>Cancelar</button>
          <button type="button" class="peligro" disabled={ocupado} onclick={borrar}>Sí, borrar</button>
        </div>
      </div>
    {:else}
      <div class="botones entre">
        <p class="nota">Borra las prácticas y las teclas aprendidas{perfiles.length > 1 && alias ? ` de ${alias}` : ''}.</p>
        <button type="button" class="pedir" disabled={ocupado} onclick={pedirBorrado}>Borrar progreso</button>
      </div>
    {/if}
    {@render avisos(mensajeBorrado)}
  </section>

  <Informe alias={alias || 'este equipo'} {sesiones} {teclas} />
</div>

<style>
  .datos { display: grid; grid-template-columns: minmax(0, 1fr); }
  /* Bloques como los demás campos de Ajustes, separados por una línea. */
  .bloque {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-2);
    padding-block: var(--space-4);
    border-bottom: 1px solid var(--border);
  }
  h3 { margin: 0; font-size: var(--text-base); font-weight: 700; }
  p { margin: 0; overflow-wrap: anywhere; }
  .nota { font-size: var(--text-sm); color: var(--fg-muted); }
  .botones { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2) var(--space-3); }
  .entre { justify-content: space-between; }
  .confirmacion {
    display: grid;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    background: var(--pending-bg);
    border-left: 4px solid var(--pending);
    border-radius: 0 var(--radius) var(--radius) 0;
  }
  .aviso {
    padding: var(--space-2) var(--space-3);
    font-size: var(--text-sm);
    background: var(--pending-bg);
    color: var(--pending);
    border-left: 4px solid var(--pending);
    border-radius: 0 var(--radius) var(--radius) 0;
  }
  .aviso.exito { background: var(--ok-bg); color: var(--ok); border-color: var(--ok); }
  .aviso.error { background: var(--error-bg); color: var(--error); border-color: var(--error); }
  /* Vacías no ocupan ni el hueco de la rejilla, y siguen en el árbol de accesibilidad. */
  [role='status']:not(:has(p)), [role='alert']:not(:has(p)) { position: absolute; }
</style>
