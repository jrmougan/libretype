<script lang="ts" module>
  export type SeccionAjustes = 'ver' | 'practicar' | 'sonido' | 'equipo';

  /** Dónde está «teclas de rebote» en cada sistema. */
  const REBOTE = [
    { es: /Windows/, sistema: 'Windows', ruta: 'Configuración › Accesibilidad › Teclado' },
    { es: /Macintosh/, sistema: 'macOS', ruta: 'Ajustes del Sistema › Accesibilidad › Teclado' },
    { es: /Linux|X11/, sistema: 'GNOME', ruta: 'Configuración › Accesibilidad › Escritura' },
    { es: /Linux|X11/, sistema: 'KDE', ruta: 'Preferencias del sistema › Accesibilidad › Filtros de teclado' },
  ] as const;

  /** Solo las del sistema en uso si se reconoce; si no, todas: callar una sería peor. */
  export function rutasDeRebote(agente: string): readonly { sistema: string; ruta: string }[] {
    const suyas = REBOTE.filter((r) => r.es.test(agente));
    return suyas.length > 0 ? suyas : REBOTE;
  }
</script>

<script lang="ts">
  /**
   * Contenido del panel de ajustes, en cuatro secciones con una a la vista. Quien lo
   * monta decide qué hacer con cada cambio.
   *
   * - Una línea de ayuda por ajuste; lo demás, en «Más información». Trece grupos
   *   seguidos con su párrafo cada uno no los leía nadie.
   * - Las cuatro están siempre montadas y se esconden con `hidden`: lo que «Este
   *   equipo» esté contando (una copia a medias) no se pierde por mirar otra pestaña.
   */
  import { tick, untrack, type Snippet } from 'svelte';
  import Marca from './Marca.svelte';
  import TamanoTexto from './TamanoTexto.svelte';
  import { LAYOUTS, type Layout } from '../keyboard/layouts';
  import { MINUTOS_PAUSA, type Preferencias } from '../preferencias';
  import { QUE_ES_PPM } from '../voz';
  import type { Actualizador, EstadoActualizacion } from '../actualizacion';
  import { version } from '../../../package.json';

  interface Props {
    prefs: Preferencias;
    onCambiar: (cambios: Partial<Preferencias>) => void;
    layoutId: string;
    /** Teclas que ya no muestran su letra. */
    aprendidas: number;
    gestorDelSistema: 'deb' | 'rpm' | 'politica' | null;
    actualizador: Actualizador | null;
    estadoAct: EstadoActualizacion;
    /** Para que se oiga una muestra al encender el sonido o mover el volumen. */
    onProbarSonido?: (cual: 'acierto' | 'fin', volumen: number) => void;
    /** Con cuál se abre. Después manda quien lo usa. */
    seccionInicial?: SeccionAjustes;
    /** Personas, copias e informe: encabezan «Este equipo». */
    equipo?: Snippet;
    layouts?: readonly Layout[];
    agente?: string;
    /** En la aplicación de escritorio un enlace no abre el navegador: ahí va la dirección. */
    escritorio?: boolean;
  }

  let {
    prefs, onCambiar, layoutId, aprendidas, gestorDelSistema, actualizador, estadoAct, onProbarSonido,
    seccionInicial = 'ver', equipo, layouts = LAYOUTS, agente = navigator.userAgent,
    escritorio = '__TAURI_INTERNALS__' in window,
  }: Props = $props();

  const DECLARACION = 'github.com/jrmougan/libretype/blob/master/docs/accesibilidad.md';
  let copiada = $state('');
  async function copiarDireccion(): Promise<void> {
    try {
      await navigator.clipboard.writeText(`https://${DECLARACION}`);
      copiada = 'Dirección copiada.';
    } catch {
      copiada = 'No se ha podido copiar. Puedes seleccionarla y copiarla a mano.';
    }
  }

  const SECCIONES: readonly { id: SeccionAjustes; nombre: string }[] = [
    { id: 'ver', nombre: 'Ver mejor' },
    { id: 'practicar', nombre: 'Practicar' },
    { id: 'sonido', nombre: 'Sonido y tono' },
    { id: 'equipo', nombre: 'Este equipo' },
  ];
  const TEMAS = [['auto', 'Igual que el ordenador'], ['claro', 'Claro'], ['oscuro', 'Oscuro']] as const;
  const LONGITUDES = [['corto', 'Cortos'], ['normal', 'Normales'], ['largo', 'Largos']] as const;
  const CONTRASTES = [['auto', 'Igual que el ordenador'], ['normal', 'Normal'], ['alto', 'Alto']] as const;

  let seccion = $state<SeccionAjustes>(untrack(() => seccionInicial));
  let lista = $state<HTMLElement | null>(null);
  /** Con la letra grande no caben a un lado: van arriba, y las flechas cambian con ellas. */
  const arriba = $derived(prefs.escala >= 1.4);
  const rutas = $derived(rutasDeRebote(agente));

  function abrir(id: SeccionAjustes): void {
    if (id === seccion) return;
    seccion = id;
    // Cada sección empieza por su principio, no a la altura de la anterior.
    const cuerpo = lista?.closest('.panel-cuerpo');
    if (cuerpo) cuerpo.scrollTop = 0;
  }

  async function alPulsar(e: KeyboardEvent): Promise<void> {
    const n = SECCIONES.length;
    const i = SECCIONES.findIndex((s) => s.id === seccion);
    const destino = e.key === (arriba ? 'ArrowRight' : 'ArrowDown') ? (i + 1) % n
      : e.key === (arriba ? 'ArrowLeft' : 'ArrowUp') ? (i + n - 1) % n
      : e.key === 'Home' ? 0
      : e.key === 'End' ? n - 1 : -1;
    if (destino < 0) return;
    e.preventDefault();
    abrir(SECCIONES[destino].id);
    await tick();
    lista?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
  }
</script>

{#snippet mas(cuerpo: Snippet)}
  <details>
    <summary>Más información</summary>
    <div class="note">{@render cuerpo()}</div>
  </details>
{/snippet}

<div class={['ajustes', { arriba }]}>
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="pestanas" role="tablist" aria-label="Secciones de ajustes"
       aria-orientation={arriba ? 'horizontal' : 'vertical'} bind:this={lista} onkeydown={alPulsar}>
    {#each SECCIONES as s (s.id)}
      <button
        type="button"
        role="tab"
        id="pestana-{s.id}"
        aria-selected={seccion === s.id}
        aria-controls="seccion-{s.id}"
        tabindex={seccion === s.id ? 0 : -1}
        onclick={() => abrir(s.id)}
      >{s.nombre}</button>
    {/each}
  </div>

  <div class="seccion" role="tabpanel" id="seccion-ver" aria-labelledby="pestana-ver" hidden={seccion !== 'ver'}>
    <!-- La muestra va arriba del todo: es donde se ve lo que hace cada ajuste. -->
    <p class="muestra-viva">La cigüeña voló sobre el río: ¡qué día más bonito!</p>

    <div class="field">
      <TamanoTexto escala={prefs.escala} conDeslizador onCambiar={(escala) => onCambiar({ escala })} />
    </div>

    <div class="field">
      <h3 id="font-l">Tipo de letra</h3>
      <div class="group" role="group" aria-labelledby="font-l">
        <button aria-pressed={prefs.fuente === 'normal'} onclick={() => onCambiar({ fuente: 'normal' })}>Normal</button>
        <button aria-pressed={prefs.fuente === 'dislexia'} onclick={() => onCambiar({ fuente: 'dislexia' })}>Para dislexia</button>
      </div>
    </div>

    <div class="field">
      <h3 id="theme-l">Tema</h3>
      <div class="group" role="group" aria-labelledby="theme-l">
        {#each TEMAS as [v, l] (v)}
          <button aria-pressed={prefs.tema === v} onclick={() => onCambiar({ tema: v })}>{l}</button>
        {/each}
      </div>
    </div>

    <div class="field">
      <h3 id="contraste-l">Contraste</h3>
      <div class="group" role="group" aria-labelledby="contraste-l">
        {#each CONTRASTES as [v, l] (v)}
          <button aria-pressed={prefs.contraste === v} onclick={() => onCambiar({ contraste: v })}>{l}</button>
        {/each}
      </div>
      <p class="note">«Alto» marca más las letras y los bordes.</p>
    </div>

    <div class="field">
      <h3 id="motion-l">Animaciones</h3>
      <div class="group" role="group" aria-labelledby="motion-l">
        <button aria-pressed={prefs.movimiento === 'auto'} onclick={() => onCambiar({ movimiento: 'auto' })}>Igual que el ordenador</button>
        <button aria-pressed={prefs.movimiento === 'reducido'} onclick={() => onCambiar({ movimiento: 'reducido' })}>Reducidas</button>
      </div>
    </div>
  </div>

  <div class="seccion" role="tabpanel" id="seccion-practicar" aria-labelledby="pestana-practicar" hidden={seccion !== 'practicar'}>
    <div class="field">
      <h3 id="ayuda-l">Letras del teclado en pantalla</h3>
      <div class="group" role="group" aria-labelledby="ayuda-l">
        <button aria-pressed={prefs.ayudaTeclado === 'auto'} onclick={() => onCambiar({ ayudaTeclado: 'auto' })}>Se van quitando</button>
        <button aria-pressed={prefs.ayudaTeclado === 'siempre'} onclick={() => onCambiar({ ayudaTeclado: 'siempre' })}>Siempre visibles</button>
      </div>
      <p class="note">
        Se quita la letra de las teclas que ya te salen con soltura{#if aprendidas > 0}:
        llevas {aprendidas}{/if}.
      </p>
    </div>

    <div class="field">
      <h3 id="longitud-l">Longitud de los textos</h3>
      <div class="group" role="group" aria-labelledby="longitud-l">
        {#each LONGITUDES as [v, l] (v)}
          <button aria-pressed={prefs.longitudTexto === v} onclick={() => onCambiar({ longitudTexto: v })}>{l}</button>
        {/each}
      </div>
      <p class="note">Cortos si cansa llegar al final; largos para coger ritmo.</p>
      {#snippet masLongitud()}
        Vale para los textos nuevos de cada lección y para las otras formas de
        practicar. La primera vez que abres una lección se usa siempre su texto original.
      {/snippet}
      {@render mas(masLongitud)}
    </div>

    <div class="field">
      <h3 id="metricas-l">Velocidad y precisión mientras practicas</h3>
      <div class="group" role="group" aria-labelledby="metricas-l">
        <button aria-pressed={!prefs.ocultarMetricas} onclick={() => onCambiar({ ocultarMetricas: false })}>Verlas</button>
        <button aria-pressed={prefs.ocultarMetricas} onclick={() => onCambiar({ ocultarMetricas: true })}>Ocultarlas</button>
      </div>
      <p class="note">Si te distraen o te agobian, ocúltalas: al terminar se siguen enseñando.</p>
      {#snippet masMetricas()}{QUE_ES_PPM}{/snippet}
      {@render mas(masMetricas)}
    </div>

    <div class="field">
      <h3 id="pausa-l">Recordarme descansar</h3>
      <div class="group" role="group" aria-labelledby="pausa-l">
        {#each MINUTOS_PAUSA as m (m)}
          <button aria-pressed={prefs.recordatorioPausa === m} onclick={() => onCambiar({ recordatorioPausa: m })}>
            {m === 0 ? 'No' : `Cada ${m} min`}
          </button>
        {/each}
      </div>
      <p class="note">Se sugiere al terminar una práctica o en la pausa, nunca mientras tecleas.</p>
    </div>

    <div class="field">
      <h3 id="temblor-l">Si a veces una tecla se repite sin querer</h3>
      <div class="group" role="group" aria-labelledby="temblor-l">
        <button aria-pressed={!prefs.ignorarRepeticion} onclick={() => onCambiar({ ignorarRepeticion: false })}>Contar todo</button>
        <button aria-pressed={prefs.ignorarRepeticion} onclick={() => onCambiar({ ignorarRepeticion: true })}>Ignorar repeticiones muy rápidas</button>
      </div>
      <p class="note">Con temblor, el dedo puede rebotar y escribir dos veces la misma letra.</p>
      {#snippet masTemblor()}
        <p>
          Se ignora la segunda si llega casi a la vez. Para que valga en todos los
          programas, tu ordenador tiene «teclas de rebote» o «teclas lentas»:
        </p>
        <ul class="rutas">
          {#each rutas as r (r.sistema)}
            <li>{#if rutas.length > 1}En {r.sistema}: {/if}{r.ruta}</li>
          {/each}
        </ul>
      {/snippet}
      {@render mas(masTemblor)}
    </div>

    <div class="field">
      <h3>Atajos de teclado</h3>
      <dl class="atajos">
        <div><dt><kbd>Esc</kbd></dt><dd>pausar</dd></div>
        <div><dt><kbd>Ctrl</kbd> y <kbd>+</kbd></dt><dd>letra más grande</dd></div>
        <div><dt><kbd>Ctrl</kbd> y <kbd>−</kbd></dt><dd>letra más pequeña</dd></div>
        <div><dt><kbd>Ctrl</kbd> y <kbd>0</kbd></dt><dd>letra al 100%</dd></div>
      </dl>
    </div>
  </div>

  <div class="seccion" role="tabpanel" id="seccion-sonido" aria-labelledby="pestana-sonido" hidden={seccion !== 'sonido'}>
    <div class="field">
      <h3 id="sonido-l">Sonido</h3>
      <div class="group" role="group" aria-labelledby="sonido-l">
        <button aria-pressed={!prefs.sonido} onclick={() => onCambiar({ sonido: false })}>Sin sonido</button>
        <button aria-pressed={prefs.sonido}
                onclick={() => { onCambiar({ sonido: true }); onProbarSonido?.('fin', prefs.volumen); }}>
          Con sonido
        </button>
      </div>
      {#if prefs.sonido}
        <label for="volumen" class="eti-valor">Volumen: <span class="valor">{Math.round(prefs.volumen * 100)}%</span></label>
        <input id="volumen" type="range" min="0.1" max="1" step="0.1"
               value={prefs.volumen}
               aria-valuetext={`${Math.round(prefs.volumen * 100)}%`}
               oninput={(e) => onCambiar({ volumen: +e.currentTarget.value })}
               onchange={(e) => onProbarSonido?.('acierto', +e.currentTarget.value)} />
      {/if}
      <p class="note">Un toque suave al acertar, otro más grave al fallar y unas notas al terminar.</p>
    </div>

    <div class="field">
      <h3 id="tono-l">Cómo te habla</h3>
      <div class="group" role="group" aria-labelledby="tono-l">
        <button aria-pressed={prefs.tono === 'juego'} onclick={() => onCambiar({ tono: 'juego' })}>Con celebración</button>
        <button aria-pressed={prefs.tono !== 'juego'} onclick={() => onCambiar({ tono: 'sobrio' })}>Tranquila</button>
      </div>
      <p class="note">Cambia los colores y los mensajes. No cambia el tamaño ni las lecciones.</p>
    </div>
  </div>

  <div class="seccion" role="tabpanel" id="seccion-equipo" aria-labelledby="pestana-equipo" hidden={seccion !== 'equipo'}>
    {@render equipo?.()}

    <div class="field">
      {#if layouts.length > 1}
        <label for="layout">Tu teclado</label>
        <select id="layout" value={layoutId} onchange={(e) => onCambiar({ layout: e.currentTarget.value })}>
          {#each layouts as l (l.id)}<option value={l.id}>{l.name}</option>{/each}
        </select>
        <p class="note">Elige el que coincida con el que tienes delante: LibreType no puede averiguarlo.</p>
      {:else}
        <!-- Con una sola no hay nada que elegir: un desplegable de una opción confunde. -->
        <h3>Tu teclado</h3>
        <p class="fijo">{layouts[0].name}. Por ahora es el único que LibreType enseña.</p>
      {/if}
    </div>

    {#if gestorDelSistema}
      <div class="field">
        <h3>Actualizaciones</h3>
        <p class="note">
          {#if gestorDelSistema === 'politica'}
            Las actualizaciones de este equipo las gestiona quien lo administra.
            La aplicación no las descarga por su cuenta ni consulta nada por
            internet.
          {:else}
            LibreType se instaló con
            {gestorDelSistema === 'deb' ? 'apt' : 'dnf'}, así que las
            actualizaciones llegan con las del resto del sistema. La
            aplicación no las descarga por su cuenta ni consulta nada por
            internet.
          {/if}
        </p>
      </div>
    {:else if actualizador}
      <div class="field">
        <h3 id="act-l">Actualizaciones</h3>
        <div class="act-manual">
          <div class="group" role="group" aria-labelledby="act-l">
            <button aria-pressed={prefs.buscarActualizaciones} onclick={() => onCambiar({ buscarActualizaciones: true })}>
              Avisarme
            </button>
            <button aria-pressed={!prefs.buscarActualizaciones} onclick={() => onCambiar({ buscarActualizaciones: false })}>
              No buscar
            </button>
          </div>
          <button
            class="enlace"
            onclick={() => void actualizador?.comprobar(true)}
            disabled={estadoAct.fase === 'buscando' || estadoAct.fase === 'descargando'}
          >
            Buscar ahora
          </button>
          {#snippet masActualizaciones()}
            Se consulta un fichero público en GitHub con el número de la última
            versión. No se envía nada de tu progreso ni de quién eres.
          {/snippet}
          {@render mas(masActualizaciones)}
          <!-- Aquí sí se cuentan todas las fases: alguien acaba de preguntar. -->
          <p class="note" role="status">
            {#if estadoAct.fase === 'buscando'}Buscando…
            {:else if estadoAct.fase === 'al-dia'}Estás en la última versión, la {estadoAct.version}.
            {:else if estadoAct.fase === 'disponible'}Hay una versión nueva, la {estadoAct.version}.
            {:else if estadoAct.fase === 'descargando'}Descargando{estadoAct.pct >= 0 ? ` ${estadoAct.pct}%` : '…'}
            {:else if estadoAct.fase === 'lista'}La {estadoAct.version} está descargada. Se instala con «Actualizar y reiniciar», en Inicio.
            {:else if estadoAct.fase === 'error'}No se ha podido comprobar. {estadoAct.mensaje}
            {/if}
          </p>
        </div>
        <p class="note">Es lo único que LibreType consulta por internet. Nunca se instala sola.</p>
      </div>
    {/if}

    <div class="field">
      <h3>Acerca de</h3>
      <div class="acerca">
        <Marca tamano={3} />
        <p class="fijo"><strong>LibreType {version}</strong><br />Software libre y gratuito, con licencia MIT.</p>
      </div>
      {#if escritorio}
        <p class="note">Qué se cumple y qué no, en la declaración de accesibilidad: <span class="direccion">{DECLARACION}</span></p>
        <button type="button" class="copiar" onclick={() => void copiarDireccion()}>Copiar la dirección</button>
        <p class="note" role="status">{copiada}</p>
      {:else}
        <p class="note">Qué se cumple y qué no:
          <a class="direccion" href="https://{DECLARACION}" target="_blank" rel="noreferrer">declaración de accesibilidad</a></p>
      {/if}
    </div>
  </div>
</div>

<style>
  .ajustes {
    display: grid;
    grid-template-columns: calc(12rem * var(--ui-scale)) minmax(0, 1fr);
    gap: var(--space-4) var(--space-8);
    align-items: start;
  }
  .ajustes.arriba { grid-template-columns: minmax(0, 1fr); gap: var(--space-2); }

  /* --- Pestañas: la elegida lleva fondo, una barra y negrita, nunca solo color. Sin
     contorno alrededor: así se distingue de la que tiene el foco. */
  .pestanas { position: sticky; top: 0; display: grid; gap: var(--space-1); }
  .arriba .pestanas {
    position: static;
    display: flex;
    flex-wrap: wrap;
    border-bottom: 1px solid var(--border);
    padding-bottom: var(--space-2);
  }
  .pestanas button {
    text-align: left;
    background: transparent;
    border: 0;
    border-left: calc(2 * var(--borde-grueso)) solid transparent;
    color: var(--fg);
  }
  .arriba .pestanas button { padding-inline: var(--space-3); border-left: 0; border-bottom: calc(2 * var(--borde-grueso)) solid transparent; }
  .pestanas button:hover { background: var(--surface-sunken); }
  .pestanas button[aria-selected='true'] {
    background: var(--accent-soft);
    border-color: var(--accent);
    font-weight: 700;
  }

  .seccion { display: grid; grid-template-columns: minmax(0, 1fr); }
  .seccion[hidden] { display: none; }
  .field {
    display: grid; gap: var(--space-2); align-content: start;
    padding-block: var(--space-4);
    border-bottom: 1px solid var(--border);
  }
  .seccion > :global(:last-child) { border-bottom: 0; }
  .seccion > .field:first-child { padding-top: 0; }
  .muestra-viva {
    margin: 0;
    padding: var(--space-3) var(--space-4);
    font-family: var(--font-drill);
    font-size: var(--text-lg);
    line-height: 1.4;
    background: var(--surface-sunken);
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  h3, label { margin: 0; font-size: var(--text-base); font-weight: 700; }
  /* El grupo segmentado y el enlace-botón son globales (styles/base.css): la
     opción elegida lleva papel, contorno, negrita y «✓», nunca solo color. */
  .field .group { justify-self: start; max-width: 100%; }
  .note { margin: 0; max-width: 68ch; font-size: var(--text-sm); color: var(--fg-muted); }
  .acerca { display: flex; align-items: center; gap: var(--space-4); }
  .copiar { justify-self: start; }
  .direccion { overflow-wrap: anywhere; color: var(--accent-ink); font-weight: 700; user-select: text; }
  a.direccion { display: inline-flex; align-items: center; min-height: var(--target-min); }
  .note p, .fijo { margin: 0; }
  /* La altura de pulsación de la línea ya trae su aire: el hueco de la rejilla sobra. */
  details { margin-block: calc(-1 * var(--space-2)); }
  .act-manual details { margin-block: 0; }
  .act-manual details[open] { flex-basis: 100%; }
  details .note { margin-bottom: var(--space-2); }
  .rutas { margin: var(--space-1) 0 0; padding-left: var(--space-6); }
  .act-manual { display: flex; align-items: center; gap: var(--space-2) var(--space-3); flex-wrap: wrap; }
  .eti-valor .valor { color: var(--accent-ink); font-variant-numeric: tabular-nums; }

  .atajos { margin: 0; display: flex; flex-wrap: wrap; gap: var(--space-2) var(--space-6); }
  .atajos div { display: flex; align-items: center; gap: var(--space-2); }
  .atajos dd { margin: 0; color: var(--fg-muted); }
  kbd {
    display: inline-block;
    padding: 0 var(--space-2);
    font-family: var(--font-key);
    font-weight: 700;
    background: var(--surface-sunken);
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
  }
  @media (forced-colors: active) {
    /* Sin fondos, la elegida se distinguiría solo por la negrita. */
    .pestanas button[aria-selected='true'] { border-color: Highlight; }
  }
</style>
