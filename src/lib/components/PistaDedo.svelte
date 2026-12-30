<script lang="ts">
  /**
   * Pista visual de la tecla siguiente: qué tecla, con qué dedo y, si es un
   * acento, qué viene después.
   *
   * Es la versión para la vista de la región `aria-live` de Drill, que ya dice
   * lo mismo en texto al lector de pantalla. Por eso todo el componente es
   * `aria-hidden`: repetirlo sería anunciar cada pulsación dos veces.
   *
   * El color del dedo nunca va solo: el título lo nombra en texto, y en la
   * tarjeta de manos la barra del dedo activo lleva además contorno y opacidad
   * completa.
   *
   * Orden de sacrificio dentro de la fila de pista (de lo primero que se va a
   * lo último), para que el teclado conserve su suelo al 200%:
   *
   * 1. La tarjeta de manos (`compacta`, y por ancho con poco sitio).
   * 2. La teja se encoge (`compacta`).
   * 3. La descripción y la flecha entre tejas (`compacta`): la fila pasa a ser
   *    de una sola línea y de alto fijo. La descripción sigue si cabe entera a
   *    la derecha del título; lo que dice lo enseñan también la teja en hueco
   *    (la vocal que completa la tilde) y la tecla Mayús o AltGr resaltada en
   *    el teclado, y la región `aria-live` de Drill lo dice siempre.
   * 4. El título se queda siempre: nombra la tecla y el dedo.
   */
  import type { Finger, KeyStep } from '../keyboard/layouts';
  import { modificadorDe, pistaDe } from '../keyboard/pista';

  interface Props {
    /** Tecla que toca pulsar, o null si la lección ha terminado. */
    paso: KeyStep | null;
    /**
     * Cuando `paso` es una tecla muerta, la pulsación que la completa (la
     * vocal de la tilde). Se dibuja después de la flecha, en discontinuo.
     */
    despues?: KeyStep | null;
    /** El carácter de la lección: en una tilde no es el de la tecla que toca. */
    caracter?: string | null;
    /** Caracteres equivocados seguidos aquí: cambia la frase, nunca el alto. */
    seguidos?: number;
    /** Bloq Mayús está puesto: hasta quitarlo no hay otra pista que dar. */
    bloqMayus?: boolean;
    /** Poco alto disponible (letra grande): se pliega la tarjeta de manos. */
    compacta?: boolean;
  }

  let {
    paso, despues = null, caracter = null, seguidos = 0, bloqMayus = false, compacta = false,
  }: Props = $props();

  /** Las manos de izquierda a derecha, con la altura relativa de cada dedo. */
  const MANOS: { dedo: Finger; alto: number }[] = [
    { dedo: 'l-pinky', alto: 0.62 },
    { dedo: 'l-ring', alto: 0.86 },
    { dedo: 'l-middle', alto: 1 },
    { dedo: 'l-index', alto: 0.9 },
    { dedo: 'thumb', alto: 0.5 },
    { dedo: 'r-index', alto: 0.9 },
    { dedo: 'r-middle', alto: 1 },
    { dedo: 'r-ring', alto: 0.86 },
    { dedo: 'r-pinky', alto: 0.62 },
  ];

  const dedoVar = (f: Finger) => `var(--finger-${f})`;

  const esEspacio = $derived(paso?.char === ' ');
  const teja = $derived(esEspacio ? 'Espacio' : (paso?.char ?? ''));

  const mod = $derived(paso && !bloqMayus ? modificadorDe(paso) : null);
  const pista = $derived(pistaDe({ paso, despues, caracter, seguidos, bloqMayus, corta: compacta }));
  /**
   * Con poco ancho al 200%, «derecho» e «izquierdo» se abrevian antes que cortar la
   * frase con puntos suspensivos, que se comía justo el dedo. Solo las largas.
   */
  const CORTO: Record<string, string> = { derecho: 'der.', izquierdo: 'izq.' };
  const partes = $derived(pista.titulo.split(/(derecho|izquierdo)/));
  const abreviable = $derived(compacta && (mod !== null || pista.titulo.length > 31));
  /** Cuántas letras tiene que caber en la línea, enteras y con el lado abreviado. */
  const largo = $derived(pista.titulo.length);
  const largoCorto = $derived(abreviable
    ? partes.reduce((n, p) => n + (CORTO[p] ?? p).length, 0) : largo);
  /** El dedo de la letra y, si hay que mantener otra tecla, el que la mantiene. */
  const dedos = $derived<Finger[]>(
    bloqMayus ? ['l-pinky'] : paso ? [paso.finger, ...(mod ? [mod.dedo] : [])] : [],
  );
</script>

<div class="pista" class:compacta class:con-modificador={mod !== null} class:bloqueada={bloqMayus} aria-hidden="true">
  {#if paso}
    <div class="tarjeta">
      <span class="tejas">
        {#if bloqMayus}
          <span class="teja larga" style:--dedo={dedoVar('l-pinky')}>Bloq Mayús</span>
        {:else}
          {#if mod}
            <span class="teja larga" style:--dedo={dedoVar(mod.dedo)}>{mod.rotulo}</span>
            <span class="flecha">+</span>
          {/if}
          <span class="teja" class:larga={esEspacio} style:--dedo={dedoVar(paso.finger)}>{teja}</span>
        {/if}
        {#if paso.dead && despues && !bloqMayus}
          <span class="flecha">→</span>
          <span class="teja despues" style:--dedo={dedoVar(despues.finger)}>{despues.char}</span>
        {/if}
      </span>
      <span class="textos">
        <strong class={['titulo', { abreviable }]} style:--largo={largo} style:--largo-corto={largoCorto}>{#each partes as parte, n (n)}{#if CORTO[parte]}<span class="lado" data-corto={CORTO[parte]}>{parte}</span>{:else}{parte}{/if}{/each}</strong>
        {#if pista.descripcion}<span class="descripcion">{pista.descripcion}</span>{/if}
      </span>
    </div>

    <div class="tarjeta manos">
      <span class="barras">
        {#each MANOS as m (m.dedo)}
          <span
            class="barra"
            class:pulgar={m.dedo === 'thumb'}
            class:activa={dedos.includes(m.dedo)}
            data-dedo={m.dedo}
            style:--dedo={dedoVar(m.dedo)}
            style:--alto={m.alto}
          ></span>
        {/each}
      </span>
      <span class="leyenda"><span>Izquierda</span><span>Derecha</span></span>
    </div>
  {:else}
    <p class="fin">Lección terminada.</p>
  {/if}
</div>

<style>
  .pista {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-2);
    align-items: stretch;
    min-width: 0;
  }
  /* Alto fijo, 68px a escala 100%: la frase cambia con cada tecla y con cada fallo,
     y si la fila creciera el teclado saltaría. Lo que no ocupa se lo lleva él. */
  .pista:not(.compacta) { height: calc(4.25rem * var(--ui-scale)); }

  .tarjeta {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius);
    padding: var(--space-1) var(--space-3);
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
  }

  .tejas { display: flex; align-items: center; gap: var(--space-2); flex: none; }

  /* 48px a escala 100%. */
  .teja {
    --lado: calc(3rem * var(--ui-scale));
    min-width: var(--lado);
    height: var(--lado);
    padding: 0 var(--space-2);
    box-sizing: border-box;
    display: grid;
    place-items: center;
    background: var(--dedo);
    color: var(--on-finger);
    border-radius: var(--radius);
    font-family: var(--font-key);
    font-size: calc(1.625rem * var(--ui-scale));
    font-weight: 700;
    line-height: 1;
    /* El canto, del color del dedo oscurecido: el velo de --scrim va encima
       del color y funciona igual en claro que en oscuro. */
    box-shadow: 0 3px 0 var(--scrim), 0 3px 0 var(--dedo);
  }
  .teja.larga { font-size: calc(1rem * var(--ui-scale)); }

  /* La vocal que completa la tilde: todavía no toca, así que va en hueco. */
  .teja.despues {
    background: var(--surface);
    color: var(--fg);
    border: 2px dashed var(--dedo);
    box-shadow: none;
  }

  .flecha { font-size: var(--text-lg); color: var(--fg-muted); }

  .textos { display: flex; flex-direction: column; min-width: 0; }
  .titulo { font-size: var(--text-md); line-height: 1.2; color: var(--fg); }
  .descripcion { font-size: var(--text-sm); line-height: 1.25; color: var(--fg-muted); }

  .manos { flex-direction: column; justify-content: center; gap: calc(var(--space-1) / 2); }

  .barras {
    display: flex;
    align-items: flex-end;
    gap: calc(0.25rem * var(--ui-scale));
    /* 36px a escala 100%: la altura del dedo más largo. */
    height: calc(2.25rem * var(--ui-scale));
  }
  .barra {
    width: calc(1.125rem * var(--ui-scale));
    height: calc(var(--alto) * 2.25rem * var(--ui-scale));
    background: var(--dedo);
    border-radius: var(--radius-chip);
    opacity: 0.28;
    box-sizing: border-box;
  }
  .barra.pulgar { width: calc(1.875rem * var(--ui-scale)); }
  /* El dedo activo no se distingue solo por el color: opacidad completa y
     contorno. */
  .barra.activa {
    opacity: 1;
    outline: 3px solid var(--fg);
    outline-offset: 1px;
  }

  .leyenda {
    align-self: stretch;
    display: flex;
    justify-content: space-between;
    gap: var(--space-2);
    font-size: var(--text-xs);
    line-height: 1.2;
    color: var(--fg-muted);
  }

  .fin { margin: 0; font-size: var(--text-lg); color: var(--fg-muted); }

  /* 1 y 2 del orden de sacrificio: con la letra grande la fila no puede
     comerse el suelo del teclado. */
  .compacta { grid-template-columns: minmax(0, 1fr); }
  .compacta .manos { display: none; }
  /* Medido a 1280x800 y a 1024x640 al 200%: con la teja a 2,25rem y el título
     grande, la pista de una tilde empujaba la última fila del teclado fuera de
     la ventana. La fila no puede medir más que el botón «¿Qué se practica?»
     que tiene al lado (--target-min): la teja cabe dentro y el texto se queda
     en el tamaño base, el que tenía la pista antes de ser tarjeta. */
  .compacta .tarjeta { padding: 0 var(--space-3); gap: var(--space-2); }
  .compacta .teja {
    --lado: calc(var(--target-min) - 6px);
    font-size: calc(1.125rem * var(--ui-scale));
    box-shadow: 0 2px 0 var(--scrim), 0 2px 0 var(--dedo);
  }
  .compacta .teja.larga { font-size: calc(0.875rem * var(--ui-scale)); padding: 0 var(--space-1); }
  /* Las dos tejas seguidas ya se leen como «primero esta, luego esa»; la
     flecha le quitaba al título el ancho que le falta a 1024 de ventana. */
  .compacta .flecha { display: none; }
  /* Una sola línea, y siempre el mismo alto. Si el texto pudiera partirse, la
     fila crecía solo cuando tocaba una tilde o una mayúscula (título y
     descripción, hasta cuatro líneas a 1024x640 al 200%) y el teclado saltaba
     98px hacia abajo y volvía a subir con cada letra acentuada. La descripción
     va a la derecha del título si cabe entera; si no, baja a una segunda línea
     que queda fuera de la caja: mejor ausente que cortada a media frase. */
  .compacta .textos {
    flex: 1 1 auto;
    flex-direction: row;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--target-min) var(--space-2);
    max-height: calc(1.2 * var(--text-base));
    overflow: hidden;
    container-type: inline-size;
  }
  /* Si la frase no cabe, baja de cuerpo antes que perder el nombre del dedo, hasta lo que
     mide la letra normal al 100%. */
  .compacta .titulo {
    --caben: var(--largo);
    --cuerpo: max(1rem * var(--factor-fuente), min(var(--text-base), 100cqi / (var(--caben) * var(--avance-negrita))));
    max-width: 100%;
    font-size: var(--cuerpo);
    line-height: 1.2;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .compacta .descripcion { font-size: var(--text-sm); line-height: 1.2; white-space: nowrap; }

  /* Letra grande y ventana estrecha (medido a 1024x640 al 200%): se abrevia el lado de
     la mano y salen las tejas que menos dicen. */
  @media (max-width: 1180px) {
    .compacta .titulo { --caben: var(--largo-corto); }
    .compacta .abreviable .lado { font-size: 0; }
    .compacta .abreviable .lado::after { content: attr(data-corto); font-size: var(--cuerpo); }
    .compacta.con-modificador .despues, .compacta.bloqueada .tejas { display: none; }
  }

  /* A 960 al 200% no caben las dos tejas y el dedo: la de Mayús ya se ve en el teclado. */
  @media (max-width: 1000px) {
    .compacta.con-modificador .teja.larga { display: none; }
  }

  /* Con poco ancho, la tarjeta de manos también es lo primero que se va. */
  @media (max-width: 40rem) {
    .pista { grid-template-columns: minmax(0, 1fr); }
    .manos { display: none; }
  }

  /* En alto contraste del sistema los fondos se pierden: el borde es lo que
     deja ver la teja y las barras (la activa conserva además su contorno). */
  @media (forced-colors: active) {
    .teja, .barra { border: 2px solid CanvasText; }
  }
</style>
