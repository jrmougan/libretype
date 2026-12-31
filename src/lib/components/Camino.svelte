<script lang="ts">
  /**
   * El camino: todas las lecciones a la vista, en sus etapas, con lo que enseña cada
   * una y cómo está. Sustituye al desplegable, que servía para elegir pero no para
   * saber dónde se está ni cuánto queda.
   *
   * Las que aún no se abren no están desactivadas: se pueden enfocar y leer, y al
   * pulsarlas dicen qué falta. Un botón muerto no explica nada, y al recorrer con Tab
   * desaparecería justo lo que viene.
   */
  import type { Layout } from '../keyboard/layouts';
  import { catalogo as catalogoApp, type Catalogo } from '../lecciones/catalogo';
  import { teclasNuevas } from '../lecciones/teclas-nuevas';
  import type { Lesson } from '../lecciones/tipos';
  import Icono, { type NombreIcono } from './Icono.svelte';
  import RotuloTecla, { ACENTOS } from './RotuloTecla.svelte';

  interface Props {
    superadas: ReadonlySet<string>;
    /** La lección que toca, o `null` si el curso está completo. */
    toca: string | null;
    layout: Layout;
    onElegir: (id: string) => void;
    catalogo?: Catalogo;
  }

  let { superadas, toca, layout, onElegir, catalogo = catalogoApp }: Props = $props();

  type Estado = 'superada' | 'toca' | 'disponible' | 'cerrada';
  const ESTADOS: Record<Estado, { texto: string; icono: NombreIcono }> = {
    superada: { texto: 'Superada', icono: 'hecho' },
    toca: { texto: 'Te toca', icono: 'seguir' },
    disponible: { texto: 'Disponible', icono: 'seguir' },
    cerrada: { texto: 'Se abre al superar la anterior', icono: 'candado' },
  };

  const estadoDe = (l: Lesson): Estado =>
    superadas.has(l.id) ? 'superada'
      : l.id === toca ? 'toca'
      : catalogo.estaDesbloqueada(l.id, superadas) ? 'disponible'
      : 'cerrada';

  /** La cerrada que se acaba de pulsar: es la única que cambia su texto. */
  let preguntada = $state<string | null>(null);
  const faltaPara = (l: Lesson): string => {
    const antes = catalogo.ultimaDisponible(superadas, catalogo.cursoDe(l.id)?.id);
    return `Se abre al superar la anterior. Ahora toca «${antes.title}».`;
  };
  const respuesta = $derived.by(() => {
    const l = preguntada === null ? undefined : catalogo.leccion(preguntada);
    return l && estadoDe(l) === 'cerrada' ? `«${l.title}»: ${faltaPara(l)}` : '';
  });

  function pulsar(l: Lesson): void {
    if (estadoDe(l) === 'cerrada') preguntada = l.id;
    else onElegir(l.id);
  }
</script>

{#each catalogo.cursos as curso (curso.id)}
  {#if catalogo.cursos.length > 1}<h3 class="curso">{curso.titulo}</h3>{/if}
  {#each catalogo.etapas(curso.id) as etapa (etapa.titulo)}
    <section class="etapa">
      {#if etapa.titulo}
        <svelte:element this={catalogo.cursos.length > 1 ? 'h4' : 'h3'} class="nombre">{etapa.titulo}</svelte:element>
      {/if}
      <ol class="lecciones">
        {#each etapa.lecciones as l (l.id)}
          {const estado = $derived(estadoDe(l))}
          {const teclas = $derived(teclasNuevas(l, layout))}
          <li>
            <button type="button" class="tarjeta {estado}" data-leccion={l.id}
                    style:--dedo="var(--{teclas[0] ? `finger-${teclas[0].dedo}` : 'border-strong'})" onclick={() => pulsar(l)}>
              <span class="titulo">
                <span class="numero">{catalogo.indiceEnCurso(l.id) + 1}</span>
                <span class="texto">{l.title}</span>
              </span>
              <span class="sr-only">. Teclas nuevas: {teclas.map((t) => t.nombre).join(', ')}. </span>
              <span class="teclas" aria-hidden="true">
                {#each teclas as t (t.etiqueta)}
                  <span class={['tecla', { signo: !ACENTOS[t.etiqueta] && !/[\p{L}\p{N}]/u.test(t.etiqueta) }]} style:--dedo="var(--finger-{t.dedo})"><RotuloTecla texto={t.etiqueta} /></span>
                {/each}
              </span>
              <span class="estado">
                <Icono nombre={ESTADOS[estado].icono} />
                <span>{estado === 'cerrada' && preguntada === l.id ? faltaPara(l) : ESTADOS[estado].texto}</span>
              </span>
            </button>
          </li>
        {/each}
      </ol>
    </section>
  {/each}
{/each}
<!-- Siempre en el árbol: una región que acaba de nacer no se anuncia. -->
<p class="sr-only" role="status">{respuesta}</p>

<style>
  .etapa { display: grid; gap: var(--space-2); }
  h3, h4, .nombre { margin: 0; font-size: var(--text-md); line-height: 1.3; }
  .curso { font-size: var(--text-lg); }
  .lecciones {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    /* Cinco por fila a 1280, y las que quepan con la letra grande. */
    grid-template-columns: repeat(auto-fill, minmax(min(100%, calc(12.5rem * var(--ui-scale))), 1fr));
    gap: var(--space-3);
  }
  li { display: grid; min-width: 0; }

  .tarjeta {
    display: grid;
    grid-template-rows: auto auto 1fr;
    align-content: start;
    justify-items: start;
    gap: var(--space-2);
    padding: var(--space-3);
    text-align: left;
    border-radius: var(--radius-card);
    min-width: 0;
    /* Con el tono de juego, del color del dedo que se estrena; con el tranquilo el tinte
       es 0% y el canto, 0px. */
    background: color-mix(in srgb, var(--dedo) var(--tinte-dedo), var(--surface));
    box-shadow: 0 var(--relieve-tarjeta) 0 var(--dedo);
  }
  .titulo { display: flex; gap: var(--space-2); align-items: baseline; min-width: 0; line-height: 1.25; }
  .numero { color: var(--fg-muted); font-weight: 700; }
  .texto { font-weight: 700; overflow-wrap: anywhere; }

  .teclas { display: flex; flex-wrap: wrap; gap: var(--space-1); }
  /* Como las del teclado en pantalla: la letra en tinta y el dedo en una barra. */
  .tecla {
    min-width: calc(1.375rem * var(--ui-scale));
    padding: 0 var(--space-1);
    text-align: center;
    font-family: var(--font-key);
    font-size: var(--text-rotulo);
    font-weight: 700;
    line-height: 1.6;
    color: var(--fg);
    background: var(--surface-sunken);
    border-bottom: 3px solid var(--dedo);
    border-radius: var(--radius-sm);
  }

  /* Una coma, al tamaño de una letra, es una mota. El acento lo agranda RotuloTecla. */
  .tecla.signo { font-size: var(--text-lg); line-height: calc(1.6 * var(--text-rotulo)); }

  .estado {
    align-self: end;
    display: flex;
    gap: var(--space-1);
    font-size: var(--text-sm);
    font-weight: 500;
    line-height: 1.3;
    color: var(--fg-muted);
  }
  .superada .estado { color: var(--ok); font-weight: 700; }
  /* Sobre el fondo hundido del ratón, --ok se queda en 4,3:1 en claro. */
  .superada:hover .estado { color: var(--fg); }
  .disponible .estado, .toca .estado { color: var(--accent-ink); font-weight: 700; }
  /* La que toca se ve de un vistazo: contorno grueso y papel de acento, y lo dice. */
  .toca { background: var(--accent-soft); box-shadow: inset 0 0 0 var(--borde-grueso) var(--accent), 0 var(--relieve-tarjeta) 0 var(--accent-deep); border-color: var(--accent); }
  .toca .numero { color: var(--accent-ink); }
  .toca:hover:not(:disabled) { background: var(--accent-soft); }
  /* Sin caja de papel, pero con todo su texto a la vista: es lo que viene. */
  .cerrada { background: var(--fondo-cerrada); border-style: dashed; box-shadow: none; }
  .cerrada .texto { font-weight: 500; }
  .cerrada .tecla { background: transparent; }

  :global(.app.compacta) .lecciones, :global(.app.compacta) .etapa { gap: var(--space-2); }
  :global(.app.compacta) .tarjeta { padding: var(--space-2) var(--space-3); gap: var(--space-1); }

  @media (forced-colors: active) {
    .toca { outline: 3px solid Highlight; outline-offset: -3px; }
  }
</style>
