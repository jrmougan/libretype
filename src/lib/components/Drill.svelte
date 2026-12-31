<script lang="ts">
  /**
   * Una lección: texto objetivo, captura, teclado y métricas.
   *
   * El campo de captura es un textarea real (fuera de pantalla pero enfocable),
   * no un manejador global de teclas. Así el texto pasa por el método de
   * entrada del sistema, que es quien compone las tildes. Interceptar `keydown`
   * a nivel de documento y reconstruir el texto sería justamente el error que
   * los spikes descartaron.
   */
  import { onMount, type Snippet } from 'svelte';
  import Keyboard from './Keyboard.svelte';
  import PistaDedo from './PistaDedo.svelte';
  import { TypingEngine, computeStats, UMBRAL_PAUSA_MS, type Stats } from '../keyboard/engine';
  import { avanzar, estadosDe, recontar, AVANCE_INICIAL, type Avance, type Decidida }
    from '../keyboard/avance';
  import { anuncioDe, type DatosPista } from '../keyboard/pista';
  import { MS_RAPIDO, type MapaDominio } from '../keyboard/dominio';
  import { crearFiltroTemblor } from '../keyboard/temblor';
  import { buildIndex, type KeyStep, type Layout } from '../keyboard/layouts';

  interface Props {
    layout: Layout;
    target: string;
    /** Suspende la captura mientras hay un panel o resultado abierto. */
    activo?: boolean;
    /** Se llama una sola vez al completar la lección, con las métricas. */
    onDone?: (stats: Stats) => void;
    /**
     * Un intento sobre una tecla concreta. Se deduce del carácter **objetivo**,
     * no del `keydown`: los spikes demostraron que no se puede emparejar un
     * carácter confirmado con la tecla que lo produjo, porque el orden de los
     * eventos cambia según el motor.
     *
     * Con ella va el carácter que se pedía y qué pulsación suya es (0, la primera): el
     * dominio es de la tecla, pero lo que se nombra al acabar es el carácter, y uno con
     * tilde son dos avisos y un solo fallo.
     */
    onTecla?: (code: string, acierto: boolean, ms: number, caracter: string, paso: number) => void;
    /** Dominio por tecla, para ir retirando la ayuda visual. */
    dominios?: MapaDominio;
    /** Métricas en vivo: las pinta la barra superior, no la lección. */
    onStats?: (s: Stats) => void;
    titulo?: string;
    explicacion?: string;
    /**
     * Un botón en lugar del que abre y cierra la explicación, para lo que tiene algo
     * mejor que enseñar que ese párrafo: «Ver las teclas» o salir del calentamiento.
     */
    accion?: { texto: string; onclick: () => void } | null;
    /**
     * Con la letra muy grande no cabe todo. El orden de sacrificio es
     * explícito: primero se pliega la explicación, luego el texto se desplaza
     * dentro de su caja, y el teclado nunca baja de legible. Esto lo decide
     * quien conoce la escala elegida, no el componente.
     */
    espacioJusto?: boolean;
    /** Permite forzar animaciones reducidas en la lección. */
    movimiento?: 'auto' | 'reducido';
    animaciones?: 'normales' | 'reducidas' | 'auto';
    /** Indica si el ejercicio está pausado. */
    pausado?: boolean;
    /** Lo que se puede hacer en pausa: lo decide quien conoce las demás pantallas. */
    tarjetaPausa?: Snippet;
    /**
     * Esc desde el propio campo. Se escucha en el `<textarea>` y no en la
     * ventana: un manejador global de teclas es justo lo que descartaron los
     * spikes, y además así Esc solo pausa cuando se está escribiendo.
     */
    onPausar?: () => void;
    /**
     * Ignorar el rebote de una tecla por temblor. Actúa antes de que el
     * carácter llegue al campo, así que el motor no se entera (ver
     * `keyboard/temblor.ts`, que explica dónde y por qué ahí).
     */
    ignorarRepeticion?: boolean;
  }

  let {
    layout, target, activo = true, onDone, onTecla, dominios, onStats,
    titulo = '', explicacion = '', accion = null, espacioJusto = false,
    movimiento = 'auto', animaciones = 'auto', pausado = false, tarjetaPausa, onPausar,
    ignorarRepeticion = false,
  }: Props = $props();

  const filtroTemblor = crearFiltroTemblor();

  /** Para enlazar el campo con su descripción aunque haya más de un Drill montado. */
  const uid = $props.id();

  const sinAnimaciones = $derived(movimiento === 'reducido' || animaciones === 'reducidas');

  let field = $state<HTMLTextAreaElement | null>(null);
  let engine: TypingEngine | null = null;

  /** Por dónde va la lección y qué salió a la primera. Lo deriva `avance.ts`. */
  let avance = $state.raw<Avance>(AVANCE_INICIAL);
  let composing = $state(false);
  let held = $state<Set<string>>(new Set());
  let stamps = $state<readonly number[]>([]);
  /** Lo que dice el sistema de Bloq Mayús en la última tecla. */
  let bloqSistema = $state(false);
  /** Cambia con cada cosa que hay que anunciar, aunque la frase sea la misma. */
  let turno = $state(0);
  /** La primera pulsación no tiene otra delante con la que medir su tiempo: espera. */
  let sinTiempo: Decidida[] = [];

  const index = $derived(buildIndex(layout));
  const states = $derived(estadosDe(avance, target));
  const stats = $derived(computeStats(recontar(avance), stamps));
  const finished = $derived(avance.pos >= target.length);
  /** Fracción escrita, para la barra de avance del pie de la tarjeta. */
  const fraccion = $derived(target.length ? avance.pos / target.length : 0);
  const bloqMayus = $derived(bloqSistema || avance.bloqPresunto);
  /** Lo último que hay en el campo no es lo que toca. */
  const enFallo = $derived(avance.seguidos > 0);

  /** Carácter que toca escribir ahora. */
  const nextChar = $derived(finished ? null : target[avance.pos]);

  /**
   * Qué tecla concreta hay que pulsar. Para una letra con tilde son dos
   * pulsaciones (`´` y luego la vocal): si hay una composición a medias, ya
   * vamos por la segunda.
   */
  const nextStep = $derived.by<KeyStep | null>(() => {
    if (!nextChar) return null;
    const steps = index.get(nextChar);
    if (!steps || steps.length === 0) return null;
    if (steps.length === 1) return steps[0];
    return composing ? steps[1] : steps[0];
  });

  // La explicación se lee antes de empezar y se aparta en cuanto se teclea:
  // ocupa sitio que necesita el teclado, pero no puede desaparecer del todo
  // porque hay quien vuelve a leerla.
  /**
   * `null` = decide la aplicación; un booleano = lo ha decidido la persona y su
   * decisión manda. Sin esto, o el botón no servía de nada durante el ejercicio
   * (cada pulsación volvía a cerrarla), o subir la letra al 200% a mitad de
   * lección dejaba la explicación abierta rompiendo la maquetación.
   */
  let decisionManual = $state<boolean | null>(null);
  const explicacionAbierta = $derived(
    decisionManual ?? (!espacioJusto && avance.confirmado === ''),
  );

  $effect(() => { onStats?.(stats); });

  /** La vocal que completa la tecla muerta, si es la muerta la que toca. */
  const despues = $derived(nextStep?.dead && nextChar ? (index.get(nextChar)?.[1] ?? null) : null);

  /** Con Bloq Mayús puesto, la tecla que toca es esa: primero se quita. */
  const pasoTeclado = $derived<KeyStep | null>(bloqMayus && nextStep
    ? { code: 'CapsLock', shift: false, altgr: false, finger: 'l-pinky', char: 'Bloq Mayús', dead: false }
    : nextStep);

  const datosPista = $derived<DatosPista>({
    paso: nextStep, despues, caracter: nextChar, seguidos: avance.seguidos, bloqMayus,
  });
  const anuncio = $derived(anuncioDe(
    datosPista, !composing && avance.pos > 0 && target[avance.pos] === target[avance.pos - 1],
  ));

  /**
   * El texto se reparte por palabras para que el salto de línea no parta ninguna:
   * cada carácter es su propio elemento, y sin este envoltorio se podría cortar
   * «por» en «po» y «r». El espacio va con la palabra de delante, y un espacio al
   * final de la línea se sigue viendo cuando le toca al cursor.
   */
  const palabras = $derived.by(() => {
    const trozos: { inicio: number; caracteres: string[] }[] = [];
    let actual: { inicio: number; caracteres: string[] } | null = null;
    [...target].forEach((ch, i) => {
      actual ??= { inicio: i, caracteres: [] };
      actual.caracteres.push(ch);
      if (ch === ' ') { trozos.push(actual); actual = null; }
    });
    if (actual) trozos.push(actual);
    return trozos;
  });

  let cajaTexto = $state<HTMLLabelElement>();

  /**
   * El texto se desplaza dentro de su caja (paso 2 del orden de sacrificio), así
   * que hay que llevar el cursor a la vista: nadie va a soltar el teclado para
   * mover la rueda a mitad de una lección. Su línea va **siempre** arriba del todo,
   * no solo cuando se sale: así lo que queda a la vista por debajo es lo que viene,
   * y al llegar al final de una línea ya se ve la siguiente. Leer por delante es
   * como mantiene el ritmo quien ya no reacciona tan rápido. Sin animación: lo que
   * importa es que esté ya.
   *
   * La distancia entre el primer carácter y el cursor no depende de cuánto esté
   * desplazada la caja, así que sirve de destino tal cual; si todo cabe, no se toca.
   */
  $effect(() => {
    void states;
    const caja = cajaTexto;
    const cursor = caja?.querySelector('.ch.current');
    const primero = caja?.querySelector('.ch');
    if (!caja || !cursor || !primero) return;
    if (caja.scrollHeight <= caja.clientHeight + 1) return;
    const destino = Math.max(0, cursor.getBoundingClientRect().top - primero.getBoundingClientRect().top);
    // Con margen: un píxel de redondeo no puede mover el texto a cada tecla.
    if (Math.abs(caja.scrollTop - destino) > 2) caja.scrollTop = destino;
  });

  /**
   * Último paso del orden de sacrificio: si con la letra grande no cabe todo, la
   * escena se desplaza. Pero antes de teclear interesa ver el título y, al
   * empezar, el texto, la pista y el teclado juntos; lo que no quepa, que sea lo
   * de arriba. Una vez por intento: después el alumno manda en su desplazamiento.
   */
  let textoEnVista = false;
  $effect(() => {
    if (avance.confirmado === '') { textoEnVista = false; return; }
    if (textoEnVista) return;
    textoEnVista = true;
    cajaTexto?.scrollIntoView?.({ block: 'start' });
  });

  onMount(() => {
    if (!field) return;

    // `autocorrect` no está en los tipos HTML de Svelte, pero WebKit sí lo
    // respeta y aquí hace falta: si macOS "corrige" lo que teclea el alumno,
    // corrompe el ejercicio.
    field.setAttribute('autocorrect', 'off');

    engine = new TypingEngine(field, {
      // El motor avisa de cada suelta ANTES de vaciar su lista al perder el foco: sin
      // quitarla aquí, la tecla con la que se salió del campo (Tab) se quedaba
      // encendida en pantalla al volver.
      physical: (ev) => {
        const pulsadas = new Set(engine!.heldCodes);
        if (!ev.down) pulsadas.delete(ev.code);
        held = pulsadas;
      },
      text: (s) => {
        // Se usa lo confirmado, no lo que se ve: mientras hay un acento a
        // medias el campo muestra `´` pero la posición de la lección no debe
        // avanzar, o la pista pediría la letra siguiente en vez de la vocal
        // que completa la tilde.
        const antes = avance;
        const sellosAntes = stamps;
        const teclas = engine!.heldCodes;
        avance = avanzar(antes, s.committed, target, {
          bloqMayus: bloqSistema,
          mayus: teclas.has('ShiftLeft') || teclas.has('ShiftRight'),
        });
        composing = s.composing;
        // Lo que sobre tras la última posición no es de la lección.
        stamps = engine!.stamps.slice(0, avance.leidos);
        if (avance.pos !== antes.pos || avance.seguidos > antes.seguidos) turno++;
        reportarTeclas(avance.decididas, sellosAntes);
      },
    });
    return () => engine?.destroy();
  });

  // Solo al entrar en la lección o volver de un panel. Perder el foco nunca
  // lo recupera: Tab y Mayús+Tab tienen que poder llegar a los demás controles.
  $effect(() => {
    if (activo && !pausado) field?.focus();
  });

  export function enfocar(): void {
    if (activo && !pausado) field?.focus();
  }

  /**
   * Apunta el primer intento de cada posición sobre las teclas que había que
   * pulsar, una sola vez: el fallo, en el primer error; el acierto, si salió a la
   * primera; al corregir, nada. Para una vocal con tilde son dos teclas, el acento
   * y la vocal, y las dos se llevan el mismo resultado. Es una aproximación —no
   * sabemos cuál de las dos falló— pero mide lo que interesa: si esa combinación
   * le sale.
   */
  function reportarTeclas(decididas: readonly Decidida[], sellosAntes: readonly number[]): void {
    if (sinTiempo.length && stamps.length >= 2) {
      const pendientes = sinTiempo;
      sinTiempo = [];
      for (const d of pendientes) apuntar(d, stamps[1] - stamps[0]);
    }
    for (const d of decididas) {
      // Un carácter dudoso se decide al borrarlo, cuando su sello ya no está.
      const sellos = d.indice < stamps.length ? stamps : sellosAntes;
      if (d.indice > 0) apuntar(d, sellos[d.indice] - sellos[d.indice - 1]);
      else if (sellos.length >= 2) apuntar(d, sellos[1] - sellos[0]);
      else sinTiempo.push(d);
    }
  }

  function apuntar(d: Decidida, ms: number): void {
    const acotado = Math.min(Math.max(0, ms || 0), UMBRAL_PAUSA_MS);
    const caracter = target[d.pos];
    (index.get(caracter) ?? []).forEach((paso, i) => onTecla?.(paso.code, d.acierto, acotado, caracter, i));
  }

  /** ¿La tecla es ahora del método de entrada? 229 es el keyCode que dan algunos motores. */
  const deComposicion = (e: KeyboardEvent): boolean => e.isComposing || composing || e.keyCode === 229;

  /** Moverían el cursor dentro de un campo que no se ve, y lo siguiente entraría en medio. */
  const DESPLAZAN = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown',
  ]);

  /**
   * Ctrl+Z, Ctrl+Mayús+Z y Ctrl+Y, y con Cmd los dos primeros. En WebKit, deshacer vacía
   * el campo entero y rehacer lo devuelve de golpe, con un solo sello de tiempo. Quien
   * manda es el `beforeinput` del campo, que también corta el menú; esto es el respaldo.
   */
  function esDeshacer(e: KeyboardEvent): boolean {
    if (e.altKey || !(e.ctrlKey || e.metaKey)) return false;
    const tecla = e.key.toLowerCase();
    return tecla === 'z' || (tecla === 'y' && e.ctrlKey);
  }

  function alPulsar(e: KeyboardEvent): void {
    mirarBloqMayus(e);
    // A mitad de un acento la tecla es del método de entrada: Esc cancela la
    // composición, e Intro o las flechas pueden confirmarla. Robárselas dejaría el
    // ´ colgado en el campo.
    if (deComposicion(e)) return;
    if (e.key === 'Escape' && onPausar) {
      e.preventDefault();
      onPausar();
      return;
    }
    if (esDeshacer(e)) {
      e.preventDefault();
      return;
    }
    // Los demás atajos no se tocan. AltGr llega en Windows como Ctrl+Alt, pero escribe.
    if ((e.ctrlKey || e.altKey || e.metaKey) && !e.getModifierState('AltGraph')) return;
    if (
      DESPLAZAN.has(e.key)
      || (e.key === 'Enter' && nextChar !== '\n')
      // Una tecla mantenida metía decenas de letras. Retroceso sí repite.
      || (e.repeat && [...e.key].length === 1)
    ) e.preventDefault();
  }

  /**
   * Bloq Mayús, según el propio evento. En la propia tecla no se puede confiar: al
   * quitarlo, Linux aún dice que está puesto. Si se pulsa con el aviso a la vista, es
   * para quitarlo; si no fuera así, la letra siguiente lo corrige.
   */
  function mirarBloqMayus(e: KeyboardEvent): void {
    if (e.code !== 'CapsLock') { bloqSistema = e.getModifierState('CapsLock'); return; }
    if (e.repeat) return;
    bloqSistema = !bloqMayus && e.getModifierState('CapsLock');
    avance = { ...avance, bloqPresunto: false };
  }

  /** En macOS, quitar Bloq Mayús solo manda el `keyup`. */
  function alSoltar(e: KeyboardEvent): void {
    if (e.code !== 'CapsLock' || e.getModifierState('CapsLock')) return;
    bloqSistema = false;
    avance = { ...avance, bloqPresunto: false };
  }

  // Se avisa una sola vez: sin el guardia, cualquier reactividad posterior
  // (un keyup que llega tarde, por ejemplo) guardaría la sesión otra vez.
  let avisado = $state(false);

  $effect(() => {
    if (finished && !composing && !avisado) {
      avisado = true;
      for (const d of sinTiempo) apuntar(d, MS_RAPIDO);
      sinTiempo = [];
      onDone?.(stats);
    }
  });

  export function restart(): void {
    decisionManual = null;
    engine?.reset();
    avance = AVANCE_INICIAL;
    stamps = [];
    sinTiempo = [];
    avisado = false;
    filtroTemblor.olvidar();
  }
</script>

<div class={['drill', { 'sin-animaciones': sinAnimaciones, compacta: espacioJusto, escribiendo: avance.confirmado !== '' }]}>
  <!-- El título va en la barra de arriba y no se repite aquí. -->
  <header class="cab">
    {#if accion}
      <button class="enlace explica" onclick={accion.onclick}>{accion.texto}</button>
    {:else if explicacion}
      <button class="enlace explica" aria-expanded={explicacionAbierta}
              onclick={() => (decisionManual = !explicacionAbierta)}>
        {explicacionAbierta ? 'Ocultar' : '¿Qué se practica?'}
      </button>
    {/if}
  </header>

  {#if explicacionAbierta && explicacion}
    <p class="focus">{explicacion}</p>
  {/if}

  <!-- Hermano de la etiqueta, no hijo: un botón dentro de un <label> es HTML
       inválido, y comparte su celda de la rejilla para taparla solo a ella. Sin
       eso se quedaba sin caja de referencia y cubría la aplicación entera,
       incluida la barra. -->
  {#if pausado}
    <div class="pausa-cartel">
      {#if tarjetaPausa}{@render tarjetaPausa()}{:else}<p>Práctica en pausa</p>{/if}
    </div>
  {/if}

  <!-- La etiqueta devuelve el foco al pulsar el texto sin interceptar teclas.
       El campo real conserva la composición del método de entrada del sistema. -->
  <!-- El nombre del campo es corto y el texto va como descripción: con la lección
       entera en el nombre, el lector la repetía cada vez que el foco volvía aquí.
       La descripción se anuncia después y se puede saltar. -->
  <label class="text" bind:this={cajaTexto}>
    <textarea
      bind:this={field}
      class="capture"
      autocomplete="off"
      autocapitalize="off"
      spellcheck="false"
      disabled={!activo || pausado}
      aria-label={titulo ? `Campo de práctica: ${titulo}` : 'Campo de práctica'}
      aria-describedby="{uid}-texto"
      onpaste={(e) => e.preventDefault()}
      onkeydown={alPulsar}
      onkeyup={alSoltar}
      onbeforeinput={(e) => {
        const ev = e as InputEvent;
        if (ev.inputType === 'insertFromPaste') {
          e.preventDefault();
          return;
        }
        // Deshacer y rehacer no son teclear: ver `esDeshacer`.
        if ((ev.inputType === 'historyUndo' || ev.inputType === 'historyRedo')
            && !ev.isComposing && !composing) {
          e.preventDefault();
          return;
        }
        // El Intro que cierra el resultado puede acabar aquí sin su `keydown`: el
        // foco cambia entre que se pulsa el botón y entra el salto de línea.
        if ((ev.inputType === 'insertLineBreak' || ev.inputType === 'insertParagraph')
            && nextChar !== '\n' && !ev.isComposing && !composing) {
          e.preventDefault();
          return;
        }
        // Capa aparte del motor: si se cancela aquí, el carácter no llega al
        // campo y el canal B (que lee el valor) no tiene nada que deshacer.
        if (ignorarRepeticion && filtroTemblor.debeIgnorar(ev, performance.now())) {
          e.preventDefault();
        }
      }}
    ></textarea>
    <span aria-hidden="true">
      {#each palabras as p (p.inicio)}
        <span class="palabra">
          {#each p.caracteres as ch, j (j)}
            {const estado = $derived(states[p.inicio + j])}
            <span class={['ch', estado, { wrong: estado === 'current' && enFallo, espacio: ch === ' ' }]}
            >{ch === ' ' ? '\u00a0' : ch}</span>
          {/each}
        </span>
      {/each}
    </span>
  </label>

  <!-- El campo es invisible, así que perder el foco no se notaba: se tecleaba y no
       pasaba nada. Lo enseña el CSS, sin tocar el foco ni el campo, y lo deja pasar
       el clic hasta la etiqueta, que es quien lo devuelve. Con el teclado no hace
       falta: el campo está justo después de los controles de arriba. -->
  <span class="aviso-foco" aria-hidden="true">Pulsa aquí para escribir</span>

  <!-- El mismo dato que el «Avance» de la barra de arriba, a golpe de vista: por
       eso no se anuncia. Va fuera de la caja que se desplaza, en su misma celda,
       para no irse con el texto. -->
  <div class="avance" aria-hidden="true">
    <span style:transform="scaleX({fraccion})"></span>
  </div>

  <!-- Para lector de pantalla: el bucle de práctica es visual y motor, pero la
       pista sí tiene que ser audible, y el progreso legible. -->
  <!-- Dos nodos que se turnan: si la frase es la misma que la anterior (otro fallo en
       el mismo sitio), un solo nodo no cambiaría y el lector se quedaría callado. -->
  <p class="sr-only" aria-live="polite"><span>{turno % 2 ? '' : anuncio}</span><span>{turno % 2 ? anuncio : ''}</span></p>
  <span id="{uid}-texto" class="sr-only">Texto: {target}</span>

  <!-- Lo mismo que la región viva de arriba, para la vista. Con la letra grande
       se pliega la tarjeta de manos para que el teclado conserve su suelo (orden
       de sacrificio en PistaDedo.svelte). -->
  <div class="hint" aria-hidden="true">
    <PistaDedo {...datosPista} compacta={espacioJusto} />
  </div>

  <div class="teclado" aria-hidden="true">
    <Keyboard {layout} {held} next={pasoTeclado} lastWrong={enFallo} {dominios} />
  </div>
</div>

<style>
  /* Tapa el texto entero y, si no cabe en su alto, sigue por encima de la pista y el
     teclado. El margen negativo es lo que evita que esa altura cuente para la fila:
     pausar no mueve nada de sitio. */
  .pausa-cartel {
    grid-area: texto;
    align-self: start;
    min-height: 100%;
    margin-bottom: -100vh;
    display: grid;
    place-content: center;
    padding: var(--space-4);
    /* Por encima del aviso de foco y de la barra de avance, que comparten su celda. */
    z-index: 2;
    background: var(--surface);
    border: var(--borde-grueso) solid var(--border-strong);
    border-radius: var(--radius-card);
  }
  .compacta .pausa-cartel { padding: var(--space-2); }

  /* El teclado se lleva el espacio que sobre; todo lo demás ocupa lo justo.
     `min-height: 0` es lo que permite que la rejilla encoja de verdad en vez
     de desbordar. */
  .drill {
    display: grid;
    /* La explicación comparte fila con su botón, que mide lo que dos líneas: así, al
       plegarse con la primera letra, el teclado no salta. */
    grid-template-areas: 'explicacion cabecera' 'texto texto' 'pista pista' 'teclado teclado';
    grid-template-columns: minmax(0, 1fr) auto;
    /* Una columna centrada: el texto, la pista y el teclado, con los mismos bordes. */
    width: min(100%, var(--ancho-practica));
    justify-self: center;
    /* Los mínimos también van en las filas: si solo los tienen los hijos,
       la rejilla puede encogerlas hasta que texto y teclado se solapen. */
    /* El suelo de la fila del texto es una línea entera: el interlineado, el
       relleno de la tarjeta (más los 4px de la barra de avance) y el borde. */
    grid-template-rows: auto
      minmax(calc(var(--interlineado) * var(--letra-practica) + 2 * var(--space-3) + 4px + 2px), auto)
      auto minmax(var(--suelo-teclado), 1fr);
    gap: var(--space-2);
    min-height: 0;
    /* El suelo de `.teclado` solo sirve mientras el límite sea el alto: cuando lo es
       el ancho, el SVG ya no crece y lo que queda por encima es hueco vacío que
       empuja a desplazar (120px a 1024x640 al 200%). El 0,33 es el alto entre el
       ancho del teclado, un poco por encima de la proporción real para no recortarle
       nunca una letra; `cqw` se mide contra `.escena`. Lo comprueba geometria.test.ts.
       Va también en la fila: si solo lo tuviera el hijo, el texto se quedaría el
       sitio y el teclado desbordaría, y el orden de sacrificio dice lo contrario. */
    --suelo-teclado: min(calc(min(34vh, 230px) * var(--ui-scale)), 33cqw);
  }

  /* Letra grande: cada fila cuesta el doble, así que la pista y la explicación
     comparten fila encima del teclado. */
  .compacta {
    gap: calc(var(--space-1) / 2);
    grid-template-areas: 'explicacion explicacion' 'texto texto' 'pista cabecera' 'teclado teclado';
    grid-template-rows: auto
      minmax(calc(var(--interlineado) * var(--letra-practica) + 2 * var(--space-1) + 4px + 2px), auto)
      auto minmax(var(--suelo-teclado), 1fr);
  }
  /* Con la letra grande la caja enseña una línea y poco más, y al llegar al final
     de esa línea no se veía nada de lo que viene: leer por delante es como mantiene
     el ritmo quien ya no reacciona tan rápido. Con el interlineado más prieto, en el
     mismo alto de caja caben la línea del cursor y la siguiente en cuanto la ventana
     da para ello (medido: dos enteras a 1280x800 al 200%; en ventanas más bajas, la
     de debajo asoma). El suelo de la fila no cambia: esto no le quita nada al
     teclado ni mueve el orden de sacrificio. */
  .compacta .text { padding: var(--space-1) var(--space-3) calc(var(--space-1) + 4px); line-height: var(--interlineado-justo); }
  /* Con interlineado propio: el «normal» de Atkinson Hyperlegible es más alto que
     el de la letra del sistema y, a doble tamaño, el botón pasaba de --target-min
     y se llevaba 2px del teclado (medido a 1024x640 al 200%). */
  .compacta .explica { padding: 0 var(--space-3); line-height: 1.2; }

  .capture {
    position: absolute;
    width: 1px; height: 1px;
    opacity: 0;
    /* No usamos display:none ni visibility:hidden: el campo tiene que poder
       recibir el foco de verdad para que llegue el texto compuesto. */
  }

  .cab { grid-area: cabecera; display: flex; align-items: center; gap: var(--space-2) var(--space-3); flex-wrap: wrap; }

  /* Con aspecto de enlace (base.css), pero sigue midiendo lo que un botón. */
  .explica {
    margin-left: auto;
    min-height: var(--target-min);
    min-width: var(--target-min);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: var(--space-2) var(--space-3);
  }

  .focus { grid-area: explicacion; align-self: center; margin: 0; color: var(--fg-muted); max-width: 78ch; min-width: 0; font-size: var(--text-base); overflow-wrap: anywhere; }

  .text {
    grid-area: texto;
    cursor: text;
    font-family: var(--font-drill);
    font-size: var(--letra-practica);
    line-height: var(--interlineado);
    background: var(--surface);
    /* Es la caja que se pulsa para escribir: cuenta como contorno de control. */
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-card);
    /* Abajo, sitio para la barra de avance: nunca tapa la última línea. */
    padding: var(--space-3) var(--space-4) calc(var(--space-3) + 4px);
    margin: 0;
    word-break: break-word;
    /* Si el texto es largo o la letra muy grande, se desplaza aquí dentro y no
       arrastra a la página entera. */
    overflow-y: auto;
    max-height: 30vh;
    scroll-margin-top: var(--space-2);
  }
  /* En pausa no se escribe: si se pudiera desplazar, sería una caja a la que el teclado
     no llega. */
  .text:has(.capture:disabled) { overflow-y: hidden; }

  /* Comparte celda con el texto y no ocupa sitio: que aparezca no mueve nada. */
  .aviso-foco {
    grid-area: texto;
    /* WebKit pinta la caja del texto, que se desplaza, encima de lo que comparte su
       celda: con la letra grande el aviso no se veía. */
    position: relative;
    z-index: 1;
    display: none;
    align-self: end;
    justify-self: end;
    margin: var(--space-1) var(--space-1) calc(var(--space-1) + 4px);
    padding: 0 var(--space-2);
    font-size: var(--text-sm);
    background: var(--accent);
    color: var(--accent-fg);
    border-radius: var(--radius);
    pointer-events: none;
  }
  .drill:has(.capture:not(:focus, :disabled)) .aviso-foco { display: block; }

  .text:has(.capture:focus-visible) {
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }
  /* Ya escribiendo, el sitio lo dice el cursor: el contorno sigue (3:1, medido), más
     fino y apagado, para no competir con la letra que toca. */
  .escribiendo .text:has(.capture:focus-visible) { outline: 2px solid var(--foco-suave); }

  /* Barra de avance de 4px pegada al borde inferior de la tarjeta. Comparte
     celda con el texto y no ocupa sitio. */
  .avance {
    grid-area: texto;
    /* Por lo mismo que `.aviso-foco`. */
    position: relative;
    z-index: 1;
    align-self: end;
    height: 4px;
    margin: 0 1px 1px;
    background: var(--surface-sunken);
    border-radius: 0 0 var(--radius-card) var(--radius-card);
    overflow: hidden;
    pointer-events: none;
  }
  .avance span {
    display: block;
    height: 100%;
    background: var(--accent);
    transform-origin: left;
    transition: transform var(--motion-base) var(--ease);
  }

  .palabra { display: inline-block; }
  /* Ningún estado va solo por color: lo pendiente, atenuado y sin subrayar; lo
     acertado, en tinta plena con subrayado sencillo; lo superado tras fallar, con
     subrayado de puntos y sin rojo, que ya está resuelto; el cursor, en bloque; y el
     cursor en una posición fallada, con fondo de error, recuadro y subrayado doble. */
  .ch { padding: 1px 0; border-bottom: 3px solid transparent; }
  /* OpenDyslexic declara una altura de letra enorme, y el fondo del cursor, que la sigue,
     tapaba la línea de debajo. En caja propia mide lo que se le diga. */
  :global(:root[data-font="dyslexic"]) .ch { display: inline-block; line-height: 1.35; }
  .ch.pending { color: var(--fg-muted); }
  .ch.correct { color: var(--fg); border-bottom-color: var(--ok); }

  .ch.corrected { color: var(--fg); border-bottom: 3px dotted var(--fg-muted); }

  .ch.current {
    background: var(--accent);
    color: var(--accent-fg);
    border-bottom-color: var(--fg);
    border-radius: var(--radius-sm) var(--radius-sm) 0 0;
    animation: blink 1.1s var(--ease) infinite;
  }

  /* No parpadea: el cursor está esperando aquí y hay que encontrarlo de un vistazo. */
  .ch.current.wrong {
    color: var(--error);
    background: var(--error-bg);
    border-bottom: 3px double var(--error);
    border-radius: 2px;
    outline: 2px solid var(--error);
    animation: none;
  }
  /* Un espacio fallado sería un hueco rojo: se dibuja su signo, «␣». Con bordes y no
     con el carácter, que no está en todas las fuentes y movería el texto. */
  .ch.espacio { position: relative; }
  .ch.current.wrong.espacio::after {
    content: '';
    position: absolute;
    inset: auto 12% 0.28em;
    height: 0.22em;
    border: solid var(--error);
    border-width: 0 0.08em 0.08em;
  }

  /* Solo la raya de abajo. Con la opacidad se iban a la vez la letra y su fondo, y la
     que toca, que es la que hay que leer, bajaba a 2,5:1 en cada parpadeo. */
  @keyframes blink { 50% { border-bottom-color: transparent; } }
  @media (prefers-reduced-motion: reduce) {
    .ch.current {
      animation: none;
      opacity: 1;
      outline: 2px solid var(--fg);
    }
  }
  :global(:root[data-motion="reducido"]) .ch.current,
  :global(:root[data-motion="reduced"]) .ch.current,
  .sin-animaciones .ch.current {
    animation: none;
    opacity: 1;
    outline: 2px solid var(--fg);
  }

  .hint { grid-area: pista; min-width: 0; }

  /* El teclado se adapta a la altura disponible, pero con suelo: por debajo de
     esto las letras dejan de leerse y un teclado ilegible es peor que uno al
     que haya que desplazarse. Si ni así cabe, es `.escena` quien se desplaza
     por dentro; nunca se recorta contenido.

     El suelo va multiplicado por `--ui-scale` porque estaba escrito en píxeles
     de caja y no en legibilidad de la letra: al 200% todo lo demás crecía, el
     teclado se pegaba al suelo y sus letras acababan más pequeñas que al 100%
     (issue #13). Ojo con el paréntesis: se multiplica el `min()` entero, no una
     de sus ramas. `min(34vh, calc(230px * var(--ui-scale)))` —que es lo que
     proponía la issue— no sirve, porque `min()` coge el menor y a 771px de alto
     el menor sigue siendo `34vh`. Esta palanca solo actúa cuando el límite es
     el ALTO; cuando lo es el ancho, el que trabaja es `--factor-tecla`. */
  .teclado {
    grid-area: teclado;
    min-height: var(--suelo-teclado);
    display: grid;
  }

  /* Colores forzados: el fondo no llega, y el cursor y el error dependían de él. */
  @media (forced-colors: active) {
    /* El subrayado transparente de lo pendiente se volvía visible y todo parecía
       acertado. Aquí se declara cada estado con los colores del sistema. */
    .ch { forced-color-adjust: none; border-bottom-color: Canvas; }
    .ch.pending { color: CanvasText; }
    .ch.correct { color: CanvasText; border-bottom-color: CanvasText; }
    .ch.corrected { color: CanvasText; border-bottom-color: CanvasText; }
    .ch.current { background: Highlight; color: HighlightText; border-bottom-color: HighlightText; }
    .ch.current.wrong {
      background: Canvas;
      color: CanvasText;
      border-bottom-color: CanvasText;
      outline-color: Highlight;
    }
    .ch.current.wrong.espacio::after { border-color: CanvasText; }
    .aviso-foco { border: 1px solid CanvasText; }
    .avance { border-top: 1px solid CanvasText; }
    .avance span { background: Highlight; }
  }
</style>
