<script lang="ts">
  /**
   * Teclado en pantalla en SVG.
   *
   * SVG y no canvas: escala nítido a cualquier tamaño (importa cuando alguien
   * pone la interfaz al 200%), es estilizable con los tokens de tema y se puede
   * inspeccionar. Un canvas sería un rectángulo opaco para cualquier ajuste del
   * sistema.
   *
   * Se guía por `code`, la posición física, nunca por el carácter: es lo único
   * que se mantiene igual entre distribuciones y entre motores.
   *
   * Cómo se ve cada tecla (dirección visual 1a):
   *
   * - Tecla de carácter: letra en mayúscula, como está impresa; fondo `--surface`, contorno `--border-strong` (la
   *   forma de la tecla tiene que llegar a 3:1, WCAG 1.4.11) y una sombra
   *   inferior que la levanta del fondo. Letra base abajo a la izquierda, la de
   *   Mayús arriba a la izquierda y la de AltGr abajo a la derecha, estas dos
   *   pequeñas y atenuadas. En la base, una barrita del color del dedo.
   * - Tecla de control: fondo `--surface-sunken` y el rótulo centrado.
   * - Tecla siguiente: rellena del color del dedo, levantada, con un anillo
   *   del mismo color separado del borde y un triángulo arriba, dentro de la
   *   tecla. El triángulo y el anillo son la señal de FORMA: nunca depende
   *   solo del color. El triángulo va dentro y no encima, como antes, porque
   *   fuera tapaba la barrita de dedo de la tecla de la fila de arriba.
   * - Acento suelto (´ ` ¨ ^): agrandado y centrado, que al tamaño de una letra es una mota
   *   y la tecla de la tilde parecía vacía.
   * - Tecla dominada: sin letras y con un punto (ver `dominio.ts`). Menos cuando se le pide
   *   lo que da con AltGr: saber la E no es saber que ahí está el euro.
   */
  import { opacidadEtiqueta, type MapaDominio } from '../keyboard/dominio';
  import { FINGER_NAMES, type Finger, type KeyDef, type KeyStep, type Layout }
    from '../keyboard/layouts';
  import { modificadorDe } from '../keyboard/pista';
  import { ACENTOS } from './RotuloTecla.svelte';

  interface Props {
    layout: Layout;
    /** Teclas físicamente pulsadas ahora mismo (canal A del motor). */
    held: ReadonlySet<string>;
    /** Tecla que toca pulsar, o null si no hay lección activa. */
    next?: KeyStep | null;
    /** Marca la última pulsación como errónea. */
    lastWrong?: boolean;
    /**
     * Teclas señaladas como grupo, por `code`. La lección cero las usa para
     * enseñar la posición de reposo: no es «pulsa esta», es «aquí van los
     * dedos».
     */
    guia?: ReadonlySet<string>;
    /**
     * Cómo se dibuja el teclado.
     *
     * - `practica` (por defecto): el de las lecciones.
     * - `reposo`: el de la lección cero. Las teclas de `guia` llevan un fondo
     *   suave y el borde del color de su dedo, todas las letras van centradas y
     *   en mayúscula —como están impresas en el teclado de verdad, que es el
     *   que la persona tiene delante— y las de `objetivos` se dibujan como la
     *   tecla siguiente.
     */
    variante?: 'practica' | 'reposo';
    /**
     * Solo en `variante="reposo"`: teclas que se dibujan como «la siguiente»
     * (rellenas, con anillo y triángulo). Si no se pasa, son las de `guia` que
     * llevan relieve, es decir, la F y la J: el ancla a la que se vuelve.
     */
    objetivos?: ReadonlySet<string>;
    /**
     * Solo en `variante="reposo"`: los signos que se estrenan. En una tecla de `guia`, el
     * que salga con Mayús o AltGr se escribe en su esquina, donde está en el teclado de la
     * práctica; sin esto, presentar la arroba señalaba un 2.
     */
    signos?: ReadonlySet<string>;
    /** Etiqueta accesible; si no se pasa, se describe la tecla objetivo. */
    etiqueta?: string;
    /**
     * Dominio por tecla, de 0 a 1. Las teclas que el alumno ya domina dejan de
     * mostrar su letra: mirar la pantalla para buscarla es el hábito que hay
     * que romper, y retirar el andamiaje poco a poco es parte de enseñar.
     * Vacío = ayuda completa.
     */
    dominios?: MapaDominio;
  }

  let {
    layout, held, next = null, lastWrong = false,
    guia = new Set<string>(), variante = 'practica', objetivos = undefined,
    signos = new Set<string>(),
    etiqueta = undefined,
    dominios = new Map<string, number>(),
  }: Props = $props();

  const U = 62;    // ancho de una tecla en unidades SVG
  const GAP = 5;
  const H = 62;
  /** Radio de la tecla, en unidades del viewBox. */
  const R = 9;

  interface Placed extends KeyDef { x: number; y: number; w: number }

  const placed = $derived.by<Placed[]>(() => {
    const out: Placed[] = [];
    layout.rows.forEach((row, r) => {
      let x = 0;
      const y = r * (H + GAP);
      for (const k of row) {
        const w = (k.width ?? 1) * U + ((k.width ?? 1) - 1) * GAP;
        out.push({ ...k, x, y, w });
        x += w + GAP;
      }
    });
    return out;
  });

  const width = $derived(
    Math.max(...layout.rows.map(r =>
      r.reduce((s, k) => s + (k.width ?? 1) * U + ((k.width ?? 1) - 1) * GAP + GAP, 0))) - GAP,
  );
  const height = $derived(layout.rows.length * (H + GAP) - GAP);

  /* El anillo de la tecla siguiente va separado del borde y sobresale de la
     tecla. Los márgenes le dejan sitio dentro del viewBox —y no como relleno
     CSS— para que forme parte de lo que se escala cuando el teclado tiene que
     encogerse. Arriba cuenta además lo que se levanta la tecla (2). */
  const ANILLO_SEPARACION = 4;
  const ANILLO_GROSOR = 3;
  const ANILLO_FUERA = ANILLO_SEPARACION + ANILLO_GROSOR;
  const MARGEN_ARRIBA = ANILLO_FUERA + 3;
  const MARGEN_LADO = ANILLO_FUERA + 1;
  const MARGEN_ABAJO = ANILLO_FUERA + 1;

  const fingerVar = (f: Finger) => `var(--finger-${f})`;

  const objetivosEfectivos = $derived<ReadonlySet<string>>(
    variante !== 'reposo'
      ? new Set<string>()
      : (objetivos ?? new Set(
          placed.filter(k => guia.has(k.code) && tieneRelieve(k)).map(k => k.code),
        )),
  );

  /** La F y la J: las de reposo de los índices, las que llevan relieve. */
  function tieneRelieve(k: KeyDef): boolean {
    return k.home === true && (k.finger === 'l-index' || k.finger === 'r-index');
  }

  function state(k: Placed): 'pressed' | 'next' | 'idle' {
    if (held.has(k.code)) return 'pressed';
    if (next && next.code === k.code) return 'next';
    if (objetivosEfectivos.has(k.code)) return 'next';
    return 'idle';
  }

  /**
   * La tecla que hay que mantener a la vez. De las dos Mayús, solo la de la mano
   * contraria a la letra: señalar las dos era decir «cualquiera», y la lección pide esa.
   */
  const modificador = $derived(next ? (modificadorDe(next)?.code ?? null) : null);

  const estrena = (ch: string | undefined): boolean => ch !== undefined && signos.has(ch);

  /** La letra como está impresa en la tecla: el teclado que se tiene delante va en mayúsculas. */
  const impresa = (k: KeyDef): string => k.base?.toUpperCase() ?? '';

  /** Cuánto se agranda un acento cuando va en una esquina, sobre lo que crece en el centro. */
  const EN_ESQUINA = 0.55;
  /**
   * Un acento en su esquina crece desde el centro de lo dibujado, para quedarse donde
   * estaba. 0,316 y 0,34 em es donde cae el centro de un signo corriente.
   */
  function enEsquina(ch: string): { veces: number; dx: string; dy: string } | null {
    const a = ACENTOS[ch];
    if (!a) return null;
    const veces = a.veces * EN_ESQUINA;
    return { veces, dx: `${(-0.316 * (1 - 1 / veces)).toFixed(3)}em`, dy: `${(a.centro - 0.34 / veces).toFixed(3)}em` };
  }

  /* La tecla siguiente se dibuja la última: su anillo sobresale hacia las
     vecinas y tiene que quedar por encima de ellas, no debajo. */
  const ordenadas = $derived(
    [...placed].sort((a, b) => Number(state(a) === 'next') - Number(state(b) === 'next')),
  );

  const label = $derived(
    etiqueta ??
      (next
        ? `Teclado en pantalla. Siguiente tecla: ${next.char === ' ' ? 'espacio' : next.char}` +
          `, con el ${FINGER_NAMES[next.finger]}` +
          (next.dead ? '. Es un acento: no aparecerá nada hasta la letra siguiente.' : '')
        : 'Teclado en pantalla.'),
  );
</script>

{#snippet acentoCentrado(k: Placed, opacidad: number, color: string, acompanado = false)}
  <!-- Con el signo que se estrena encima, le deja sitio. -->
  {const a = $derived(ACENTOS[k.base!])}
  <text class="lbl main centro" style:--veces={a.veces * (acompanado ? 0.6 : 1)}
        x={k.x + k.w / 2} y={k.y + H * (acompanado ? 0.66 : 0.5)} dy="{a.centro}em" opacity={opacidad} fill={color}>{k.base}</text>
{/snippet}

<svg
  class="keyboard"
  viewBox="{-MARGEN_LADO} {-MARGEN_ARRIBA} {width + 2 * MARGEN_LADO} {height + MARGEN_ARRIBA + MARGEN_ABAJO}"
  role="img"
  aria-label={label}
  preserveAspectRatio="xMidYMid meet"
>
  {#each ordenadas as k (k.code)}
    {const st = $derived(state(k))}
    {const isMod = $derived(modificador === k.code)}
    {const enGuia = $derived(guia.has(k.code))}
    {const reposo = $derived(variante === 'reposo')}
    {const control = $derived(!!k.label)}
    {const opac = $derived(control || reposo || (next?.altgr && next.code === k.code) ? 1 : opacidadEtiqueta(dominios.get(k.code) ?? 0))}
    {const dedo = $derived(fingerVar(k.finger))}
    {const tinta = $derived(st === 'next'
      ? 'var(--on-finger)'
      : st === 'pressed' && !lastWrong ? 'var(--accent-fg)' : null)}
    <g data-code={k.code} class={['key', st, { mod: isMod, control, guia: enGuia, wrong: st === 'pressed' && lastWrong }]}>
      <!-- Sombra inferior: el canto de la tecla. La siguiente la lleva del
           color de su dedo, oscurecido con el velo de --scrim. -->
      {#if st !== 'pressed'}
        <rect class="sombra" x={k.x} y={k.y + (st === 'next' ? 4 : 2)} width={k.w} height={H} rx={R}
              fill={st === 'next' ? dedo : `color-mix(in srgb, ${dedo} var(--canto-dedo), var(--border-strong))`} />
        {#if st === 'next'}
          <rect class="sombra" x={k.x} y={k.y + 4} width={k.w} height={H} rx={R} fill="var(--scrim)" />
        {/if}
      {/if}

      <rect
        class="cap"
        x={k.x} y={k.y} width={k.w} height={H} rx={R}
        fill={st === 'pressed'
          ? (lastWrong ? 'var(--error-bg)' : 'var(--accent)')
          : st === 'next' ? dedo
          : reposo && enGuia ? `color-mix(in srgb, ${dedo} 18%, var(--surface))`
          : control && !isMod && !enGuia ? 'var(--surface-sunken)'
          : reposo ? 'var(--surface)' : `color-mix(in srgb, ${dedo} var(--tinte-dedo), var(--surface))`}
        stroke={st === 'next' || (reposo && enGuia)
          ? dedo
          : isMod || enGuia ? 'var(--accent)'
          : st === 'pressed' && lastWrong ? 'var(--error)' : 'var(--border-strong)'}
        stroke-width={reposo && enGuia ? 2 : isMod || enGuia ? 3 : 1.5}
        stroke-dasharray={isMod && st !== 'pressed' ? '7 4' : undefined}
      />

      <!-- Barra de color del dedo. Nunca es la única señal: el nombre del dedo
           va también en texto en la pista de la lección. En la tecla siguiente
           no hace falta: la tecla entera ya es de ese color. -->
      {#if (k.base || k.label) && st !== 'next'}
        <rect
          class="dedo"
          x={k.x + 5} y={k.y + H - 7} width={k.w - 10} height="4" rx="2"
          fill={dedo} opacity={st === 'pressed' ? 0.95 : 0.7}
        />
      {/if}

      <!-- Muesca de la F y la J, como su relieve: es lo que permite volver a
           la fila de reposo sin mirar. Algo a la derecha del centro para no
           pisar el rabito de la j; centrada cuando la letra va centrada. -->
      {#if tieneRelieve(k)}
        <rect class="muesca" x={k.x + k.w / 2 - (reposo ? 7 : 2)} y={k.y + H - 12} width="14" height="3" rx="1.5"
              fill={tinta ?? 'var(--fg-muted)'} />
      {/if}

      {#if control}
        <!-- «Bloq Mayús» no cabe en una línea a un tamaño que se lea. -->
        {const lineas = $derived(k.label!.split(' '))}
        <text class="lbl small" fill={tinta ?? 'var(--fg-muted)'}>
          {#each lineas as linea, n (n)}<tspan
            x={k.x + k.w / 2} y={k.y + H / 2 + 4 + (n * 2 - lineas.length + 1) * 11}>{linea}</tspan>{/each}
        </text>
      {:else if reposo && enGuia && (estrena(k.shift) || estrena(k.altgr))}
        <!-- Lo que se estrena, en su esquina y más marcado que lo que ya se conocía. -->
        {#if ACENTOS[k.base!]}
          {@render acentoCentrado(k, 1, tinta ?? 'var(--fg)', true)}
        {:else}
          <text class="lbl main" x={k.x + 9} y={k.y + H - 15} fill={tinta ?? 'var(--fg)'}>{impresa(k)}</text>
        {/if}
        {#if estrena(k.shift)}
          {const e = $derived(enEsquina(k.shift!))}
          <text class="lbl main sup estrena" style:--veces={e?.veces} dx={e?.dx} dy={e?.dy}
                x={k.x + 6} y={k.y + 23} fill={tinta ?? 'var(--fg)'}>{k.shift}</text>
        {/if}
        {#if estrena(k.altgr)}
          <text class="lbl main alt estrena" x={k.x + k.w - 8} y={k.y + H - 15} fill={tinta ?? 'var(--fg)'}>{k.altgr}</text>
        {/if}
      {:else if reposo && enGuia && ACENTOS[k.base!]}
        {@render acentoCentrado(k, 1, tinta ?? 'var(--fg)')}
      {:else if reposo}
        <!-- Lección cero: la letra como está impresa en la tecla de verdad. -->
        <text class="lbl main centro" x={k.x + k.w / 2} y={k.y + H / 2 + 8}
              fill={tinta ?? 'var(--fg)'}>{impresa(k)}</text>
      {:else}
        {#if k.shift && k.shift !== impresa(k)}
          <text x={k.x + 9} y={k.y + 21} class="lbl tiny sup" opacity={opac}
                style:--veces={enEsquina(k.shift)?.veces} dx={enEsquina(k.shift)?.dx} dy={enEsquina(k.shift)?.dy}
                fill={tinta ?? (opac < 1 ? 'var(--fg)' : 'var(--fg-muted)')}>{k.shift}</text>
        {/if}
        {#if ACENTOS[k.base!]}
          {@render acentoCentrado(k, opac, tinta ?? 'var(--fg)')}
        {:else}
          <text
            x={k.x + 9} y={k.y + H - 15} class="lbl main" opacity={opac}
            fill={tinta ?? 'var(--fg)'}
          >{impresa(k)}</text>
        {/if}
        {#if k.altgr}
          <text x={k.x + k.w - 9} y={k.y + H - 15} class="lbl tiny alt" opacity={opac}
                fill={tinta ?? (opac < 1 ? 'var(--fg)' : 'var(--fg-muted)')}>{k.altgr}</text>
        {/if}
        <!-- La tecla aprendida no se queda vacía, que parecería un fallo de
             dibujo: lleva una marca que significa «esta ya te la sabes». -->
        {#if opac === 0}
          <circle cx={k.x + k.w / 2} cy={k.y + H / 2 - 2} r="3.5"
                  fill={tinta ?? 'var(--fg-muted)'} />
        {/if}
      {/if}

      <!-- Señal de forma para la tecla objetivo: quien no distinga el color
           igualmente ve el anillo y el triángulo. -->
      {#if st === 'next'}
        <rect
          class="anillo"
          x={k.x - ANILLO_SEPARACION - ANILLO_GROSOR / 2}
          y={k.y - ANILLO_SEPARACION - ANILLO_GROSOR / 2}
          width={k.w + 2 * ANILLO_SEPARACION + ANILLO_GROSOR}
          height={H + 2 * ANILLO_SEPARACION + ANILLO_GROSOR}
          rx={R + ANILLO_SEPARACION + ANILLO_GROSOR / 2}
          fill="none" stroke={dedo} stroke-width={ANILLO_GROSOR}
        />
        <path
          d="M {k.x + k.w / 2 - 6} {k.y + 5} L {k.x + k.w / 2 + 6} {k.y + 5} L {k.x + k.w / 2} {k.y + 12} Z"
          fill="var(--on-finger)"
        />
      {/if}
    </g>
  {/each}
</svg>

<style>
  /* Ocupa el hueco que le deja el contenedor y se escala para caber entero:
     es la pieza que absorbe la diferencia cuando la ventana es baja o el texto
     está al 200%. */
  .keyboard {
    width: 100%;
    height: 100%;
    min-height: 0;
    display: block;
  }

  .key { transition: transform var(--motion-fast) var(--ease); }
  .key rect { transition: fill var(--motion-fast) var(--ease); }
  /* La siguiente se levanta y la pulsada se hunde hasta su sombra. En el SVG
     los px de un transform son unidades del viewBox; MARGEN_ARRIBA y
     MARGEN_ABAJO cuentan con estos 2. */
  .key.next { transform: translateY(-2px); }
  .key.pressed { transform: translateY(var(--relieve-tecla)); }
  /* El canto asoma lo que diga el tono (tokens.css), sin salirse del hueco entre filas. */
  .key:not(.next) .sombra { transform: translateY(calc(var(--relieve-tecla) - 2px)); }

  .lbl {
    font-family: var(--font-key);
    pointer-events: none;
    user-select: none;
  }
  /* `--veces` solo lo llevan los acentos sueltos (ver RotuloTecla.svelte). */
  .main { font-size: calc(var(--text-key-main) * var(--veces, 1)); font-weight: 500; }
  .centro { text-anchor: middle; }
  .small { font-size: var(--text-key-small); text-anchor: middle; }
  .tiny { font-size: calc(var(--text-key-tiny) * var(--veces, 1)); }
  .alt { text-anchor: end; }
  .estrena { font-weight: 700; }
  /* La `y` de esta etiqueta es una constante del viewBox (k.y + 21), así que al
     crecer la letra principal se le echa encima. Se sube en proporción a lo que
     ha crecido la fuente; a escala 1 es translateY(0). */
  .sup { transform: translateY(calc(-22px * (var(--factor-tecla) - 1))); }

  /* Alto contraste del sistema. Fondos y bordes ya llegan en Canvas y CanvasText
     (final de tokens.css); Highlight se pone aquí y no en :root porque en el HTML
     dejaría sin texto los botones (ver allí). Todos los dedos van a Highlight: con
     la paleta del sistema no hay nueve colores que distinguir, y lo que importa es
     que la siguiente destaque, con su anillo y su triángulo. El dedo sigue dicho
     en texto en la pista. Además:
     - se apagan las barras de dedo, que en Highlight harían de cada tecla una
       candidata a «la siguiente»;
     - la pulsación fallida, sin su fondo de error, se confundiría con una tecla
       en reposo: lleva el borde grueso y discontinuo. */
  @media (forced-colors: active) {
    .keyboard {
      --tinte-dedo: 0%;
      --canto-dedo: 0%;
      --accent: Highlight;
      --accent-fg: HighlightText;
      --on-finger: HighlightText;
      --finger-l-pinky: Highlight;
      --finger-l-ring: Highlight;
      --finger-l-middle: Highlight;
      --finger-l-index: Highlight;
      --finger-r-index: Highlight;
      --finger-r-middle: Highlight;
      --finger-r-ring: Highlight;
      --finger-r-pinky: Highlight;
      --finger-thumb: Highlight;
    }
    .dedo { display: none; }
    .key.wrong .cap { stroke-width: 4; stroke-dasharray: 5 3; }
  }
</style>
