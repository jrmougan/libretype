<script lang="ts">
  /**
   * Lección cero: dónde van las manos.
   *
   * Antes existía este agujero: la aplicación abría directamente en un
   * ejercicio. Quien nunca ha tecleado al tacto se perdía ahí mismo, porque
   * nadie le había dicho que los dedos van sobre `asdf` y `jklñ` ni que la F y
   * la J llevan un relieve para encontrar la posición sin mirar.
   *
   * Una idea y una acción por pantalla: el título y el dibujo bastan por sí solos, y el
   * texto completo va debajo, porque al contrario que el tópico del onboarding, las
   * personas mayores sí leen las instrucciones.
   *
   * Sin cronómetro y sin puntuación a propósito: aquí no se mide nada, tampoco en el
   * paso de equivocarse.
   */
  import { onMount, tick, untrack } from 'svelte';
  import Keyboard from './Keyboard.svelte';
  import Manos, { dedosDeMano, PASO_TECLA } from './Manos.svelte';
  import Postura from './Postura.svelte';
  import { ES_ISO, FINGER_NAMES, type Layout } from '../keyboard/layouts';
  import { esRespuesta, PASOS, type PasoPide } from '../leccion-cero';

  interface Props {
    layout?: Layout;
    onTerminar?: () => void;
    /** Quien vuelve a repasar esto no va a la primera lección, sino a la suya. */
    textoTerminar?: string;
    /** Por dónde seguir si se dejó a medias. */
    pasoInicial?: number;
    /** Se llama al cambiar de paso, para poder volver a él. */
    onPaso?: (paso: number) => void;
  }

  let { layout = ES_ISO, onTerminar, textoTerminar = 'Ir a la primera lección', pasoInicial = 0, onPaso }: Props = $props();

  const uid = $props.id();
  // Fuera de rango, al primero: el recuerdo es de cuando había otros pasos.
  let i = $state(untrack(() => (PASOS[pasoInicial] ? pasoInicial : 0)));
  let campo = $state<HTMLTextAreaElement | null>(null);
  let titulo = $state<HTMLHeadingElement | null>(null);
  let caja = $state<HTMLElement | null>(null);
  let dentro = $state<HTMLElement | null>(null);
  let pulsadas = $state<Set<string>>(new Set());
  let hechas = $state<Set<string>>(new Set());
  let aviso = $state('');
  /** La última pulsación no era la que tocaba. */
  let fallada = $state(false);
  /** En la palabra: cuántas letras lleva y si ya se ha equivocado alguna vez. */
  let letras = $state(0);
  let haFallado = $state(false);
  /** Hay más texto del que cabe, y queda por leer. */
  let desborda = $state(false);
  let queda = $state(false);

  const paso = $derived(PASOS[i]);
  const pide = $derived(paso.pide ?? []);
  const palabra = $derived(paso.palabra ?? []);
  const conCampo = $derived(pide.length > 0 || palabra.length > 0);
  const pendientes = $derived(pide.filter((p) => !hechas.has(p.code)));
  const listo = $derived(pendientes.length === 0 && letras >= palabra.length);
  const ultimo = $derived(i === PASOS.length - 1);
  /** Con muchas se piden de una en una; la F y la J, juntas. */
  const enFila = $derived(pide.length > 2);
  const pedidas = $derived(enFila ? pendientes.slice(0, 1) : pendientes);
  const toca = $derived<PasoPide | undefined>(palabra[letras]);
  const senaladas = $derived(palabra.length > 0 ? (toca ? [toca] : []) : pedidas);

  const conDedo = (p: PasoPide): string =>
    `la ${p.comoSeLlama}, con el ${FINGER_NAMES[p.dedo]}`;

  /** Dos avisos iguales seguidos dejarían muda la región viva: el espacio los distingue. */
  function decir(frase: string): void {
    aviso = aviso === frase ? `${frase}\u00a0` : frase;
  }

  function responder(code: string): void {
    const esperada = pide.find((p) => p.code === code);
    fallada = !esperada;
    if (!esperada) {
      const [sigue] = pendientes;
      if (listo) fallada = false;
      else if (enFila) decir(`Esa no es. Busca ${conDedo(sigue)}, sin prisa.`);
      else if (pide.length === 2) decir(`Esa no es. Busca la ${pide.map((p) => p.comoSeLlama).join(' y la ')} con el relieve, sin prisa.`);
      else decir(`Esa no es. Busca ${conDedo(sigue)}, sin prisa.`);
    } else if (!hechas.has(code)) {
      hechas = new Set([...hechas, code]);
      const [sigue] = pendientes;
      decir(`Bien, esa es la ${esperada.comoSeLlama}.${sigue ? ` Ahora ${conDedo(sigue)}.` : ''}`);
    }
  }

  function escribir(code: string): void {
    if (!toca) return;
    if (code === 'Backspace') {
      decir('Retroceso borra, pero aquí no hace falta.');
      return;
    }
    fallada = code !== toca.code;
    if (fallada) haFallado = true;
    else letras += 1;
    decir(instruccion);
  }

  /** Lo que se pide en la palabra. Es también la respuesta a lo que se acaba de pulsar. */
  const instruccion = $derived(
    !toca ? ''
      : fallada ? `¿Ves? El cursor te espera en la ${toca.comoSeLlama}. Púlsala y sigue.`
      : haFallado ? `Ahora ${conDedo(toca)}.`
      : `Equivócate a propósito: pulsa una tecla que no sea la ${toca.comoSeLlama}.`,
  );

  const exito = $derived(
    palabra.length === 0 ? 'Eso es. Los dedos ya saben dónde están.'
      : haFallado ? 'Eso es. Has fallado, has seguido y no ha pasado nada.'
      : 'Eso es. El día que falles, el cursor te esperará.',
  );

  /** Con el foco en el campo, las teclas de desplazarse mueven el texto, si hay más. */
  function desplazar(code: string): boolean {
    if (!caja) return false;
    const pagina = caja.clientHeight * 0.8;
    const cuanto = ({
      ArrowDown: 60, ArrowUp: -60, PageDown: pagina, PageUp: -pagina,
      End: caja.scrollHeight, Home: -caja.scrollHeight,
    } as Record<string, number>)[code];
    if (cuanto === undefined && !/^Arrow/.test(code)) return false;
    if (cuanto !== undefined) caja.scrollTop += cuanto;
    return true;
  }

  /**
   * Pulsar con el ratón la tecla dibujada, que es lo que pide el cuerpo, dejaba el campo
   * sin foco y las teclas sin responder. Seleccionar texto sigue siendo posible.
   */
  function alClicar(ev: MouseEvent): void {
    const enControl = ev.target instanceof Element && ev.target.closest('button, a, label');
    if (!campo || enControl || !(getSelection()?.isCollapsed ?? true)) return;
    campo.focus({ preventScroll: true });
  }

  function alPulsar(ev: KeyboardEvent): void {
    // Solo el canal físico: aquí no se escribe texto, se comprueba posición.
    if (!esRespuesta(ev)) return;
    ev.preventDefault();
    if (desplazar(ev.code) || ev.repeat) return;
    if (listo) {
      if (ev.code === 'Enter' || ev.code === 'NumpadEnter') void ir(i + 1);
      return;
    }
    pulsadas = new Set([...pulsadas, ev.code]);
    if (palabra.length > 0) escribir(ev.code);
    else responder(ev.code);
  }

  function soltar(ev: KeyboardEvent): void {
    const s = new Set(pulsadas);
    s.delete(ev.code);
    pulsadas = s;
  }

  function alPerderFoco(): void {
    pulsadas = new Set();
  }

  function medir(): void {
    if (!caja) return;
    const resto = caja.scrollHeight - caja.clientHeight;
    desborda = resto > 1;
    queda = resto - caja.scrollTop > 8;
  }

  /** Cada paso se empieza a leer por arriba, y el foco nunca se queda en el documento. */
  function situar(): void {
    (campo ?? titulo)?.focus({ preventScroll: true });
    if (caja) caja.scrollTop = 0;
    medir();
  }

  function seguirLeyendo(): void {
    if (caja) caja.scrollTop += caja.clientHeight * 0.8;
    // El botón se va al llegar al final: el foco no puede irse con él.
    (campo ?? caja)?.focus({ preventScroll: true });
  }

  onMount(() => {
    situar();
    const observador = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir);
    if (caja) observador?.observe(caja);
    if (dentro) observador?.observe(dentro);
    window.addEventListener('blur', alPerderFoco);
    return () => {
      observador?.disconnect();
      window.removeEventListener('blur', alPerderFoco);
    };
  });

  /**
   * El segundo clic de un doble clic, que se saltaba una lámina. Vale para los cuatro
   * botones porque comparten sitio: el primer clic cambia cuál hay debajo del puntero.
   * Intro y Espacio llegan con `detail` a 0.
   */
  const esRepetido = (e: MouseEvent): boolean => e.detail > 1;

  async function ir(n: number): Promise<void> {
    i = Math.max(0, Math.min(PASOS.length - 1, n));
    hechas = new Set();
    pulsadas = new Set();
    aviso = '';
    fallada = false;
    haFallado = false;
    letras = 0;
    onPaso?.(i);
    // El campo solo existe en los pasos que piden algo: hay que esperar a que esté.
    await tick();
    situar();
  }

  /**
   * Las manos van encima de la fila de reposo. Las medidas se leen del teclado ya
   * pintado: copiarlas aquí las dejaría en otro sitio el día que cambie una tecla.
   */
  function encuadrar(nodo: HTMLElement): void {
    const svg = nodo.querySelector('svg.keyboard');
    const tapa = (code: string) => svg?.querySelector(`[data-code="${code}"] .cap`);
    const num = (e: Element | null | undefined, a: string) => Number(e?.getAttribute(a));
    const [a, s] = [tapa('KeyA'), tapa('KeyS')];
    const vista = svg?.getAttribute('viewBox')?.split(' ').map(Number);
    const escala = (num(s, 'x') - num(a, 'x')) / PASO_TECLA;
    if (!vista || !(escala > 0)) return;
    // La punta, en el tercio de abajo de la tecla: la letra se sigue leyendo.
    const x = num(a, 'x') + num(a, 'width') / 2;
    const y = num(a, 'y') + num(a, 'height') * 0.76;
    encuadre = [(vista[0] - x) / escala, (vista[1] - y) / escala, vista[2] / escala, vista[3] / escala].join(' ');
  }
  let encuadre = $state<string | undefined>(undefined);
</script>

<!-- El clic solo devuelve el foco al campo: con el teclado no hace falta.  -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<section class={['cero', { 'con-teclado': paso.dibujo === 'teclado' }]} aria-labelledby="cero-tit" onclick={alClicar}>
  <div class="columna">
    <!-- Solo se enfoca cuando hay que desplazarla: es la única manera de leerla entera
         con el teclado. -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      class="texto"
      bind:this={caja}
      onscroll={medir}
      role={desborda ? 'region' : undefined}
      aria-label={desborda ? `Explicación: ${paso.titulo}` : undefined}
      tabindex={desborda ? 0 : undefined}
    >
      <div class="dentro" bind:this={dentro}>
        <!-- En los pasos que piden algo el foco va al campo, y sin esto un lector de
             pantalla no diría de qué va el paso. En los demás va al título y basta. -->
        <header aria-live={conCampo ? 'polite' : 'off'}>
          <p class="etapa">Antes de empezar · paso {i + 1} de {PASOS.length}</p>
          <h2 id="cero-tit" bind:this={titulo} tabindex="-1">{paso.titulo}</h2>
        </header>

        {#if conCampo}
          <!-- Mismo patrón que Drill: un campo real, enfocable, dentro de una
               etiqueta. Al hacer clic en cualquier parte del recuadro se enfoca solo,
               sin JavaScript, y el lector de pantalla lo anuncia como un control. No
               hay manejador global de teclado, que es lo que este proyecto evita. -->
          <label class={['prueba', { completa: listo }]}>
            <textarea
              class="captura"
              bind:this={campo}
              readonly
              aria-label="Zona de prueba"
              aria-describedby="{uid}-pide"
              onkeydown={alPulsar}
              onkeyup={soltar}
              onblur={alPerderFoco}
            ></textarea>

            {#if palabra.length > 0}
              <!-- La palabra hace de dibujo: se ve que el cursor no se mueve. -->
              <span class="palabra" aria-hidden="true">
                {#each palabra as p, n (p.code)}
                  <span class={['letra', { hecha: n < letras, cursor: n === letras, espera: n === letras && fallada }]}
                  >{p.comoSeLlama.toLowerCase()}</span>
                {/each}
              </span>
            {/if}

            {#if listo}
              <p class="ok" id="{uid}-pide"><span aria-hidden="true">✓ </span>{exito}</p>
            {:else if palabra.length > 0}
              <p class="pide" id="{uid}-pide">{instruccion}</p>
            {:else}
              <!-- Cada tecla, en una teja del color de su dedo, como en el teclado de
                   al lado. El nombre del dedo va también escrito: el color solo
                   refuerza. Sigue siendo una frase: «Pulsa la F (índice) y luego…». -->
              <p class="pide" id="{uid}-pide">
                <span class="verbo">Pulsa la</span>
                {#each pedidas as p, n (p.code)}
                  {#if n > 0}{' '}{/if}<span class="pedida">
                    {#if n > 0}<span class="luego">y luego la</span>{/if}
                    <strong
                      class={['teja', { larga: p.comoSeLlama.length > 6 }]}
                      style:--dedo="var(--finger-{p.dedo})"
                    >{p.comoSeLlama}</strong>
                    <span class="nombre-dedo">({FINGER_NAMES[p.dedo]})</span>
                  </span>
                {/each}
              </p>
            {/if}

            {#if enFila}
              <!-- Cuántas van. Lo que falta lo dice la frase; esto es para la vista. Al acabar
                   se quedan las ocho puestas. -->
              <span class="fila" aria-hidden="true">
                {#each pide as p (p.code)}
                  <span
                    class={['mini', { hecha: hechas.has(p.code), ahora: p === pedidas[0] }]}
                    style:--dedo="var(--finger-{p.dedo})"
                  >{p.comoSeLlama}</span>
                {/each}
              </span>
            {/if}
            <!-- La respuesta sale en la misma línea que la sugerencia: nada se mueve. -->
            <p class="eco" aria-hidden="true">
              {#if listo}Pulsa Intro para seguir.
              {:else if aviso && palabra.length === 0}{aviso}
              {:else}Si no responde, haz clic dentro de este recuadro.{/if}
            </p>
            <span class="sr-only" aria-live="polite">{listo ? `${exito} Pulsa Intro para seguir.` : aviso}</span>
          </label>
        {/if}

        <div class="cuerpo">
          {#each paso.cuerpo as parrafo, n (parrafo)}
            <p class={{ marcada: paso.marcas?.[n] }}>
              {#if paso.marcas?.[n]}<span class="numero" aria-hidden="true">{n + 1}</span>{/if}<span>{parrafo}</span>
            </p>
          {/each}
        </div>
      </div>
    </div>
    {#if queda}
      <button type="button" class="mas" tabindex="-1" aria-hidden="true" onclick={seguirLeyendo}>Sigue más abajo ↓</button>
    {/if}
  </div>

  <div class="lamina">
    {#if paso.dibujo === 'teclado'}
      <div class="teclado" {@attach encuadrar}>
        <Keyboard
          {layout}
          held={pulsadas}
          lastWrong={fallada}
          variante="reposo"
          guia={new Set(paso.guia)}
          objetivos={new Set(senaladas.map((p) => p.code))}
          etiqueta={senaladas.length
            ? `Teclado en pantalla con ${senaladas.length === 1 ? 'una tecla señalada' : `${senaladas.length} teclas señaladas`}.`
            : 'Teclado en pantalla.'}
        />
        <div class="manos"><Manos sobreTeclado {encuadre} dedos={senaladas.flatMap((p) => dedosDeMano(p.dedo))} /></div>
      </div>
    {:else if paso.dibujo === 'postura'}
      <Postura marcas={paso.marcas} mirada={!paso.marcas} />
    {:else}
      <!-- El tramo llano, dibujado: ahí es donde se abandona, y no es el final. -->
      <svg class="camino" viewBox="0 0 440 300" aria-hidden="true">
        <path class="base" d="M 24 276 H 416" />
        <path class="sube" d="M 34 254 C 90 250 96 176 146 170 S 236 172 272 164 S 330 70 372 62" />
        {#each [[34, 254], [146, 170], [209, 170], [272, 164]] as [x, y] (x)}
          <circle class="dia" cx={x} cy={y} r="11" />
        {/each}
        <rect class="tecla" x="350" y="24" width="60" height="60" rx="13" />
        <path class="visto" d="M 366 55 L 377 66 L 396 42" />
      </svg>
    {/if}
  </div>

  <nav class="pasos" aria-label="Pasos de «Antes de empezar»">
    <button onclick={(e) => { if (!esRepetido(e)) ir(i - 1); }} disabled={i === 0}>Anterior</button>

    <!-- Los puntos no dependen del color: los hechos van rellenos, el actual es
         una píldora más ancha y los pendientes son un aro. Y el texto lo dice;
         para el lector de pantalla ya lo dice la cabecera. -->
    <div class="progreso-pasos" aria-hidden="true">
      <ol class="puntos">
        {#each PASOS as p, n (p.titulo)}
          <li class={{ hecho: n < i, actual: n === i }}></li>
        {/each}
      </ol>
      <span class="cuenta">paso {i + 1} de {PASOS.length}</span>
    </div>

    <!-- Mientras falte algo por pulsar, seguir es saltárselo, y se dice así. Un solo
         botón, siempre en el mismo sitio: nadie se queda encallado. -->
    {#if !listo}
      <button class="enlace" title="Por si alguna tecla no responde" onclick={(e) => { if (!esRepetido(e)) ir(i + 1); }}>Saltar esta comprobación</button>
    {:else if ultimo}
      <button class="primario" onclick={(e) => { if (!esRepetido(e)) onTerminar?.(); }}>{textoTerminar}</button>
    {:else}
      <button class="primario" onclick={(e) => { if (!esRepetido(e)) ir(i + 1); }}>Siguiente</button>
    {/if}
  </nav>
</section>

<style>
  /* En pantallas anchas, el texto a un lado y el dibujo al otro: así cabe todo sin
     desplazarse, que es el punto. Con tope de ancho y de alto, y centrado: en una
     ventana enorme los botones se quedaban a un palmo de lo que se lee. */
  .cero {
    display: grid;
    gap: var(--space-3) var(--space-6);
    grid-template-areas: 'texto lamina' 'pasos pasos';
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) auto;
    min-height: 0;
    width: min(100%, calc(75rem * max(1, 0.8 * var(--ui-scale))));
    height: min(100%, calc(38rem * var(--ui-scale)));
    justify-self: center;
    align-self: center;
  }
  /* El límite aquí es el ancho, no el alto: la columna tiene que ser lo bastante
     ancha para que el teclado alcance su suelo a lo alto. El `min(100%, …)` es para
     una ventana estrecha, donde además esto ya va apilado. */
  .con-teclado {
    grid-template-columns: minmax(0, 1fr)
      minmax(min(100%, calc(min(34vh, 230px) * var(--teclado-proporcion))), 1.1fr);
  }
  .columna { grid-area: texto; position: relative; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); }
  .texto {
    display: grid;
    align-content: start;
    /* Sin esto, las filas se encogen hasta el mínimo de cada hijo en vez de dejar que se
       desplace la caja: la zona de prueba se salía por debajo de su recuadro. */
    grid-auto-rows: max-content;
    min-height: 0;
    overflow-y: auto;
    /* El contorno de foco de la zona de prueba sale de su caja; sin este margen lo
       recortaba el desplazamiento y solo se veía arriba y abajo. */
    padding: var(--margen-foco);
    margin-inline: calc(-1 * var(--margen-foco));
  }
  .texto:focus-visible { outline-offset: -3px; }
  .dentro { display: grid; gap: var(--space-4); }
  .lamina { grid-area: lamina; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); }
  .teclado { position: relative; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr); }
  .manos { position: absolute; inset: 0; pointer-events: none; }
  .pasos { grid-area: pasos; }

  /* Que queda texto se tiene que ver: sin esto nadie buscaba lo que no asomaba. Va
     encima, y no en su propia fila, para que aparecer y desaparecer no mueva nada. */
  .mas {
    position: absolute;
    bottom: calc(-1 * var(--space-2));
    right: var(--space-4);
    /* Se pulsa en 48px, pero solo se pinta la píldora: así tapa menos texto. */
    border-block: calc((var(--target-min) - 1.2em - 2 * var(--space-1)) / 2) solid transparent;
    padding: var(--space-1) var(--space-3);
    border-radius: calc(var(--target-min) / 2);
    border-inline: 0;
    background: var(--fg) padding-box;
    color: var(--bg);
    font-size: var(--text-sm);
    line-height: 1.2;
    font-weight: 700;
  }
  .mas:hover:not(:disabled) { background: var(--fg) padding-box; }

  /* Por debajo de esto, con el teclado en su suelo, al texto le quedaría una columna
     de unas cuarenta letras: mejor uno encima del otro. */
  @media (max-width: 1120px) {
    .con-teclado {
      grid-template-areas: 'texto' 'lamina' 'pasos';
      grid-template-columns: minmax(0, 1fr);
      /* El teclado, en su suelo y con alto fijo: si dependiera del texto, saltaría al
         acertar la última tecla. */
      grid-template-rows: minmax(0, 1fr) min(34vh, 230px) auto;
      gap: var(--space-2);
    }
    /* Y lo que se pide, al lado de lo que se lee: uno debajo del otro no caben. */
    .con-teclado .dentro { grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: var(--space-2) var(--space-4); align-items: start; }
    .con-teclado header { grid-column: 1 / -1; }
    .con-teclado .cuerpo p { font-size: var(--text-base); line-height: 1.3; }
    .con-teclado .cuerpo { gap: var(--space-1); }
  }

  .etapa {
    margin: 0 0 var(--space-1);
    font-size: var(--text-sm);
    font-weight: 700;
    color: var(--accent-ink);
    font-variant-numeric: tabular-nums;
  }
  h2 { margin: 0; font-size: var(--text-2xl); line-height: 1.15; text-wrap: balance; }
  /* El foco pasa por el título para que se lea, pero no es un control. */
  h2:focus { outline: none; }

  /* Texto generoso y ancho de lectura cómodo: esta pantalla se lee, no se
     escanea. */
  .cuerpo { max-width: 72ch; display: grid; gap: var(--space-2); }
  .cuerpo p { margin: 0; font-size: var(--text-md); line-height: 1.5; }
  .cuerpo .marcada { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: var(--space-2); }
  .numero {
    display: grid;
    place-items: center;
    width: 1.6em;
    height: 1.6em;
    border-radius: var(--radius-chip);
    background: var(--accent);
    color: var(--accent-fg);
    font-family: var(--font-key);
    font-weight: 700;
    line-height: 1;
  }

  /* El campo está fuera de pantalla pero es enfocable de verdad: es lo que
     recibe las pulsaciones. */
  .captura { position: absolute; width: 1px; height: 1px; opacity: 0; }

  /* El recuadro de acción: discontinuo mientras espera, continuo y en verde al
     completarse. */
  .prueba {
    position: relative;
    cursor: text;
    border: 2px dashed var(--accent);
    border-radius: var(--radius-card);
    padding: var(--space-3) var(--space-4);
    background: var(--accent-soft);
    display: grid;
    gap: var(--space-2);
    min-height: var(--target-min);
  }
  .prueba:has(.captura:focus-visible) {
    border-style: solid;
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }
  /* El estado no depende solo del color: cambia el borde y el texto. */
  .prueba.completa { border-style: solid; border-color: var(--ok); background: var(--ok-bg); }

  .pide {
    margin: 0;
    font-size: var(--text-lg);
    line-height: 1.3;
    font-weight: 700;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }
  .luego, .nombre-dedo { font-size: var(--text-base); font-weight: 400; }
  .pedida { display: inline-flex; align-items: center; gap: var(--space-2); flex-wrap: wrap; }
  /* La teja repite la tecla del teclado: del color de su dedo y con la letra en
     el tono que contrasta con él. */
  .teja {
    display: inline-grid;
    place-items: center;
    min-width: calc(3rem * var(--ui-scale));
    min-height: calc(3rem * var(--ui-scale));
    padding: 0 var(--space-2);
    font-family: var(--font-key);
    font-size: var(--text-cifra);
    font-weight: 700;
    background: var(--dedo);
    color: var(--on-finger);
    border-radius: var(--radius);
    box-shadow: 0 3px 0 var(--scrim), 0 3px 0 var(--dedo);
  }
  /* «Barra espaciadora» no es una letra: va en la letra de la interfaz y más
     pequeña, para que la teja no ocupe medio recuadro. */
  .teja.larga { font-family: inherit; font-size: var(--text-base); padding: 0 var(--space-4); }
  .ok { margin: 0; font-size: var(--text-lg); line-height: 1.3; color: var(--ok); font-weight: 700; }
  /* Sobre el fondo de acento suave el texto secundario va en tinta plena. */
  .eco { margin: 0; font-size: var(--text-sm); line-height: 1.4; color: var(--fg); }

  /* Las ocho, en pequeño: rellena la que ya está, en hueco la que falta. */
  .fila { display: flex; flex-wrap: wrap; gap: var(--space-1); }
  .mini {
    display: grid;
    place-items: center;
    width: calc(1.75rem * var(--ui-scale));
    height: calc(1.75rem * var(--ui-scale));
    border: 2px dashed var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--surface);
    font-family: var(--font-key);
    font-size: var(--text-sm);
    font-weight: 700;
    line-height: 1;
  }
  .mini:nth-child(4) { margin-right: var(--space-3); }
  .mini.ahora { border: 3px solid var(--fg); }
  .mini.hecha { border: 2px solid var(--dedo); background: var(--dedo); color: var(--on-finger); }

  .palabra { display: flex; gap: var(--space-1); font-family: var(--font-drill); font-size: var(--text-drill); line-height: 1.1; }
  .letra { padding: 0 var(--space-2); border-bottom: 4px solid transparent; border-radius: var(--radius-sm); color: var(--fg-muted); }
  .letra.hecha { color: var(--ok); }
  .letra.cursor { color: var(--fg); background: var(--surface); border-bottom-color: var(--accent); font-weight: 700; }
  /* El cursor que espera, como en la lección: forma además de color. */
  .letra.espera { border-bottom: 6px double var(--error); }

  .camino { display: block; width: 100%; height: 100%; min-height: 0; }
  .camino path, .camino circle, .camino rect { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .base { stroke: var(--border-strong); stroke-width: 5; }
  .sube { stroke: var(--accent); stroke-width: 9; }
  .camino .dia { fill: var(--surface); stroke: var(--accent); stroke-width: 6; }
  .camino .tecla { fill: var(--accent); }
  .visto { stroke: var(--accent-fg); stroke-width: 8; }

  /* Volver a un lado y seguir al otro, como en cualquier asistente. */
  .pasos { display: flex; align-items: center; justify-content: space-between; gap: var(--space-3); min-height: var(--target-primario); }

  .progreso-pasos { display: flex; align-items: center; gap: var(--space-3); }
  .cuenta {
    font-size: var(--text-sm);
    color: var(--fg-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .puntos { display: flex; align-items: center; gap: var(--space-2); list-style: none; margin: 0; padding: 0; }
  .puntos li {
    width: calc(0.625rem * var(--ui-scale));
    height: calc(0.625rem * var(--ui-scale));
    border-radius: var(--radius-chip);
    border: 2px solid var(--border-strong);
    background: transparent;
  }
  .puntos li.hecho { background: var(--ok); border-color: var(--ok); }
  .puntos li.actual {
    width: calc(1.75rem * var(--ui-scale));
    background: var(--accent);
    border-color: var(--accent);
  }

  /* El aspecto es el de `.enlace` de base.css; aquí solo se fija que, por mucho
     que parezca un enlace, mida lo que un botón. */
  .enlace { min-height: var(--target-min); min-width: var(--target-min); white-space: nowrap; }
  @media (max-width: 1000px) { .enlace { white-space: normal; line-height: 1.1; } }

  /* Letra grande. En dos columnas, con el teclado, el texto no cabe ni en una palabra
     por línea: se apila. El teclado se queda en su suelo y el texto baja a la letra
     pequeña de esa escala, que ya mide más que la normal, para que quepa entero. Por
     qué paso se va lo dice la fila de los botones. */
  :global(.app.compacta) .cero { gap: var(--space-1) var(--space-3); }
  :global(.app.compacta) .cero:not(.con-teclado) { grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); }
  :global(.app.compacta) .con-teclado {
    grid-template-areas: 'texto' 'lamina' 'pasos';
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) min(33vw, 34vh, 230px) auto;
  }
  :global(.app.compacta) .etapa { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  :global(.app.compacta) .cero h2 { font-size: var(--text-xl); line-height: 1.1; }
  :global(.app.compacta) .dentro { gap: var(--space-2); }
  :global(.app.compacta) .cuerpo { max-width: none; gap: var(--space-1); }
  :global(.app.compacta) .cuerpo p { font-size: var(--text-base); line-height: 1.35; }
  :global(.app.compacta) .con-teclado h2 { font-size: var(--text-lg); }
  :global(.app.compacta) .con-teclado .dentro { grid-template-columns: minmax(0, 1fr); gap: var(--space-1); }
  :global(.app.compacta) .con-teclado .cuerpo { gap: 0; }
  :global(.app.compacta) .con-teclado .cuerpo p { font-size: var(--text-sm); line-height: 1.25; }
  :global(.app.compacta) .prueba { padding: var(--space-1) var(--space-3); gap: calc(var(--space-1) / 2) var(--space-3); grid-template-columns: auto minmax(0, 1fr); align-items: center; }
  :global(.app.compacta) .pide, :global(.app.compacta) .ok { font-size: var(--text-base); grid-column: 1 / -1; }
  :global(.app.compacta) .palabra + * { grid-column: 2; }
  :global(.app.compacta) .palabra { font-size: var(--text-xl); }
  :global(.app.compacta) .eco { grid-column: 1 / -1; line-height: 1.25; }
  :global(.app.compacta) .teja { min-width: calc(1.75rem * var(--ui-scale)); min-height: calc(1.75rem * var(--ui-scale)); }
  :global(.app.compacta) .pasos button { padding-block: 0; }
  :global(.app.compacta) .puntos { display: none; }

  @media (forced-colors: active) {
    .teja { border: 2px solid CanvasText; box-shadow: none; }
    .numero, .mas { border: 2px solid CanvasText; background: Canvas; color: CanvasText; }
    .puntos li.hecho, .puntos li.actual { background: CanvasText; }
    .mini.hecha { border: 2px solid CanvasText; background: Canvas; color: CanvasText; }
    .mini.ahora { border-color: Highlight; }
    .letra.cursor { border-bottom-color: Highlight; }
    .camino { --accent: Highlight; --accent-fg: HighlightText; }
  }
</style>
