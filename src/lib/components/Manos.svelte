<script lang="ts" module>
  import type { Finger } from '../keyboard/layouts';

  /** En el teclado hay un solo «pulgar»; en el dibujo hay dos, y AltGr es del derecho. */
  export type DedoMano = Exclude<Finger, 'thumb'> | 'l-thumb' | 'r-thumb';

  /** El espacio vale con cualquiera de los dos pulgares: se señalan los dos. */
  export const dedosDeMano = (dedo: Finger): DedoMano[] =>
    dedo === 'thumb' ? ['l-thumb', 'r-thumb'] : [dedo];

  /** Lo que separa dos teclas vecinas, en unidades de este dibujo. */
  export const PASO_TECLA = 67;
</script>

<script lang="ts">
  /**
   * Dos manos vistas desde arriba, cada dedo en su color. Los que se señalan llevan
   * contorno grueso y el color entero: nunca solo color.
   *
   * Siempre es decorativa: quien la usa ya dice en texto qué dedo es.
   *
   * Cada dedo es una línea gruesa de punta redonda. Primero se pintan todos los
   * contornos y luego todos los rellenos, y así lo que queda es la silueta de la mano y
   * no diez piezas sueltas.
   *
   * El origen es la punta del meñique izquierdo y las puntas van separadas lo que dos
   * teclas: `sobreTeclado` las pone en línea, y la lección cero puede colocarlas encima
   * de la fila de reposo solo con el `encuadre`.
   */
  interface Props {
    dedos?: readonly DedoMano[];
    /** Dedos encogidos sobre la fila de reposo, y las teclas de debajo a la vista. */
    sobreTeclado?: boolean;
    /** `viewBox`, si no vale el de por defecto. */
    encuadre?: string;
  }
  let { dedos = [], sobreTeclado = false, encuadre }: Props = $props();

  /** La mano izquierda: ancho del dedo, punta y nudillo. La derecha es su espejo. */
  interface Dedo { nombre: string; ancho: number; punta: [number, number]; nudillo: [number, number] }
  const NATURAL: Dedo[] = [
    { nombre: 'pinky', ancho: 42, punta: [0, 50], nudillo: [30, 165] },
    { nombre: 'ring', ancho: 47, punta: [67, 13], nudillo: [82, 150] },
    { nombre: 'middle', ancho: 49, punta: [134, 0], nudillo: [136, 145] },
    { nombre: 'index', ancho: 47, punta: [201, 16], nudillo: [190, 152] },
    { nombre: 'thumb', ancho: 50, punta: [258, 128], nudillo: [186, 232] },
  ];
  const ENCOGIDA: Dedo[] = [
    { nombre: 'pinky', ancho: 42, punta: [0, 0], nudillo: [24, 96] },
    { nombre: 'ring', ancho: 46, punta: [67, 0], nudillo: [76, 82] },
    { nombre: 'middle', ancho: 48, punta: [134, 0], nudillo: [134, 76] },
    { nombre: 'index', ancho: 46, punta: [201, 0], nudillo: [192, 84] },
    { nombre: 'thumb', ancho: 48, punta: [268, 92], nudillo: [196, 176] },
  ];
  const ANCHO = 9 * PASO_TECLA;
  const espejo = (x: number): number => ANCHO - x;

  const palma = (y: number, lado: (x: number) => number): string => {
    const p = (x: number, dy: number) => `${lado(x)} ${y + dy}`;
    return `M ${p(8, 16)} Q ${p(60, -14)} ${p(134, -14)} Q ${p(200, -14)} ${p(214, 20)} Q ${p(226, 90)} ${p(196, 130)}`
      + ` Q ${p(178, 160)} ${p(178, 260)} L ${p(60, 260)} Q ${p(58, 160)} ${p(30, 120)} Q ${p(2, 80)} ${p(8, 16)} Z`;
  };

  interface Trazo { dedo: DedoMano; color: string; ancho: number; d: string }
  const trazos = $derived.by<Trazo[]>(() => {
    const mano = sobreTeclado ? ENCOGIDA : NATURAL;
    return ([['l', (x: number) => x], ['r', espejo]] as const).flatMap(([m, lado]) =>
      mano.map((d) => ({
        dedo: `${m}-${d.nombre}` as DedoMano,
        color: d.nombre === 'thumb' ? 'var(--finger-thumb)' : `var(--finger-${m}-${d.nombre})`,
        ancho: d.ancho,
        // La punta redonda sobresale medio ancho: se baja para que acabe justo en su sitio.
        d: `M ${lado(d.punta[0])} ${d.punta[1] + d.ancho / 2} L ${lado(d.nudillo[0])} ${d.nudillo[1]}`,
      })));
  });
  const quietos = $derived(trazos.filter((t) => !dedos.includes(t.dedo)));
  const activos = $derived(trazos.filter((t) => dedos.includes(t.dedo)));
  const palmas = $derived.by(() => {
    const y = sobreTeclado ? 84 : 152;
    return [palma(y, (x) => x), palma(y, espejo)];
  });
  const uid = $props.id();
  const borde = $derived(sobreTeclado ? 5 : 7);
  const bordeActivo = $derived(sobreTeclado ? 7 : 13);
</script>

<svg class={['manos-dibujo', { sobre: sobreTeclado }]} viewBox={encuadre ?? '-38 -16 679 240'} aria-hidden="true">
  <!-- Las muñecas se desvanecen: cortadas en seco parecían otra cosa. -->
  <defs>
    <linearGradient id="{uid}-fin" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="170" y2="240">
      <stop offset="0" stop-color="#fff" /><stop offset="1" stop-color="#fff" stop-opacity="0" />
    </linearGradient>
    <mask id="{uid}-manos" maskUnits="userSpaceOnUse" x="-60" y="-40" width="740" height="290">
      <rect x="-60" y="-40" width="740" height="290" fill="url(#{uid}-fin)" />
    </mask>
  </defs>
  <g class="quietas" mask={sobreTeclado ? `url(#${uid}-manos)` : undefined}>
    {#each palmas as d (d)}<path class="contorno palma" {d} stroke-width={borde * 2} />{/each}
    {#each quietos as t (t.dedo)}<path class="contorno" d={t.d} stroke-width={t.ancho + borde * 2} />{/each}
    {#each palmas as d (d)}<path class="piel" {d} />{/each}
    {#each quietos as t (t.dedo)}
      <path class="dedo" data-dedo={t.dedo} d={t.d} stroke-width={t.ancho} style:--dedo={t.color} />
    {/each}
  </g>
  <g class="senaladas">
    {#each activos as t (t.dedo)}
      <path class="contorno" d={t.d} stroke-width={t.ancho + bordeActivo * 2} />
      <path class="dedo activo" data-dedo={t.dedo} d={t.d} stroke-width={t.ancho} style:--dedo={t.color} />
    {/each}
  </g>
</svg>

<style>
  .manos-dibujo { display: block; width: 100%; height: 100%; min-height: 0; }
  path { fill: none; stroke-linecap: round; stroke-linejoin: round; }
  .contorno { stroke: var(--border-strong); }
  .piel { fill: var(--surface-sunken); }
  /* Atenuado, pero sin dejar de ser su color: es lo que enseña qué dedo es cada uno. */
  .dedo { stroke: color-mix(in srgb, var(--dedo) 38%, var(--surface)); }
  .senaladas .contorno { stroke: var(--fg); }
  .dedo.activo { stroke: var(--dedo); }

  /* Encima del teclado, las letras de debajo tienen que seguir leyéndose. */
  .sobre .quietas { opacity: 0.5; }
  .sobre .senaladas { opacity: 0.8; }

  /* Con la paleta del sistema no hay nueve colores: lo señalado va en Highlight. */
  @media (forced-colors: active) {
    .dedo { stroke: Canvas; }
    .dedo.activo { stroke: Highlight; }
  }
</style>
