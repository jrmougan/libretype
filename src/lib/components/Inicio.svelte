<script lang="ts">
  /**
   * La pantalla de Inicio: responde a «¿y ahora qué?» antes que a «¿qué hay?».
   *
   * Por orden de peso: lo que toca, con un solo botón principal que recibe el foco
   * (Intro sigue sin leer nada más); el camino entero; y las otras formas de
   * practicar. Esta pantalla sí se puede desplazar, al contrario que la práctica.
   *
   * El avance se cuenta en lecciones y nada más: ni rachas, ni puntos, ni velocidad.
   */
  import { onMount } from 'svelte';
  import { FINGER_NAMES, type Layout } from '../keyboard/layouts';
  import { catalogo as catalogoApp, type Catalogo } from '../lecciones/catalogo';
  import { MODOS, type Modo } from '../lecciones/modos';
  import { teclasNuevas } from '../lecciones/teclas-nuevas';
  import type { Lesson } from '../lecciones/tipos';
  import Camino from './Camino.svelte';
  import Icono from './Icono.svelte';
  import RotuloTecla from './RotuloTecla.svelte';

  interface Props {
    /** La lección que toca, o `null` si el curso está completo. */
    toca: Lesson | null;
    /** Curso que se sigue, para decir cuánto se lleva. */
    cursoId?: string;
    superadas: ReadonlySet<string>;
    haySesiones: boolean;
    /** No se ha podido abrir la base de datos: lo practicado antes no se ve. */
    errorAlmacen?: boolean;
    layout: Layout;
    /** Con más de un perfil, quién practica; vacío si no hay que decirlo. */
    alias?: string;
    /** La lección propia con la que se estuvo la última vez. */
    propia?: { id: string; titulo: string } | null;
    /** Paso en el que se dejó la lección cero, desde 1; `null` si no está a medias. */
    ceroEnPaso?: number | null;
    onLeccion: (id: string) => void;
    onModo: (modo: Modo) => void;
    onCero: () => void;
    onColocacion: () => void;
    onCambiarPersona: () => void;
    onTraerCopia: () => void;
    catalogo?: Catalogo;
  }

  let {
    toca, cursoId, superadas, haySesiones, errorAlmacen = false, layout, alias = '', propia = null, ceroEnPaso = null,
    onLeccion, onModo, onCero, onColocacion, onCambiarPersona, onTraerCopia, catalogo = catalogoApp,
  }: Props = $props();

  let principal = $state<HTMLButtonElement | null>(null);

  const curso = $derived(catalogo.cursos.find((c) => c.id === cursoId) ?? catalogo.principal);
  const numero = $derived(toca ? catalogo.indiceEnCurso(toca.id) + 1 : 0);
  const teclas = $derived(toca ? teclasNuevas(toca, layout) : []);
  const hechas = $derived(curso.lecciones.filter((l) => superadas.has(l.id)).length);
  const total = $derived(curso.lecciones.length);
  /** Colocar tiene sentido mientras quede algo por abrir. */
  const quedanCerradas = $derived(curso.lecciones.some((l) => !catalogo.estaDesbloqueada(l.id, superadas)));

  const avance = $derived(
    hechas === 0 ? `Son ${total} lecciones, una detrás de otra y a tu ritmo.`
      : hechas === total ? `Has superado las ${total} lecciones.`
      : `Llevas ${hechas} de ${total} lecciones superadas.`,
  );

  export function enfocar(): void {
    principal?.focus();
  }
  onMount(enfocar);
</script>

<div class="inicio">
  <!-- Sin esto, quien llevaba diez lecciones ve la primera y cree que lo ha perdido todo. -->
  {#if errorAlmacen}
    <p class="aviso" role="alert">
      <strong>No se ha podido abrir tu progreso guardado, y por eso no lo ves aquí.</strong>
      Cierra LibreType y vuelve a abrirla. Mientras tanto puedes practicar: lo que hagas se
      guarda aparte y se junta con lo demás en cuanto se pueda abrir.
    </p>
  {/if}
  {#if alias}
    <div class="saludo">
      <p>Hola, <strong>{alias}</strong></p>
      <button type="button" class="enlace" onclick={onCambiarPersona}><Icono nombre="persona" />Cambiar de persona</button>
    </div>
  {/if}

  <section class="principal" aria-labelledby="toca-tit">
    {#if toca}
      <div class="que">
        <p class="antetitulo">{haySesiones ? 'Te toca' : 'Empieza por aquí'} · lección {numero} de {total}</p>
        <h2 id="toca-tit">{toca.title}</h2>
        <p class="foco">{toca.focus}</p>
        <div class="botones">
          <button type="button" class="primario" bind:this={principal} onclick={() => onLeccion(toca.id)}>
            {haySesiones ? `Seguir con la lección ${numero}` : 'Empezar'}
          </button>
          {#if propia}
            <button type="button" class="enlace" onclick={() => onLeccion(propia.id)}>Volver a «{propia.titulo}»</button>
          {/if}
        </div>
      </div>
      <!-- El color refuerza y el dedo se dice con su nombre, debajo de cada tecla. -->
      <div class="nuevas">
        <p id="nuevas-tit">{teclas.length === 1 ? 'Tecla nueva' : 'Teclas nuevas'}</p>
        <ul aria-labelledby="nuevas-tit" class={{ muchas: teclas.length > 5 }}>
          {#each teclas as t (t.etiqueta)}
            <li>
              <span class="sr-only">{t.nombre}, </span>
              <span class={['tecla', { larga: t.etiqueta.length > 1 }]} style:--dedo="var(--finger-{t.dedo})" aria-hidden="true"><RotuloTecla texto={t.etiqueta} /></span>
              <span class="dedo">{t.etiqueta === 'Mayús' ? 'los dos meñiques' : FINGER_NAMES[t.dedo]}</span>
            </li>
          {/each}
        </ul>
      </div>
    {:else}
      <div class="que">
        <p class="antetitulo">{curso.titulo}</p>
        <h2 id="toca-tit">Has completado el camino</h2>
        <p class="foco">
          Ya conoces todas las teclas. Lo que queda es usarlas: repasa lo aprendido o
          coge soltura con las palabras de cada día.
        </p>
        <div class="botones">
          <button type="button" class="primario" bind:this={principal} onclick={() => onModo('continua')}>Repasar lo aprendido</button>
          <button type="button" onclick={() => onModo('fluidez')}>Coger soltura</button>
          {#if propia}
            <button type="button" class="enlace" onclick={() => onLeccion(propia.id)}>Volver a «{propia.titulo}»</button>
          {/if}
        </div>
      </div>
    {/if}
  </section>

  <section class="camino" aria-labelledby="camino-tit">
    <div class="cabecera">
      <h2 id="camino-tit">Tu camino</h2>
      <p class="avance">{avance}</p>
      <div class="enlaces">
        <button type="button" class="enlace" onclick={onCero}>
          <Icono nombre="manos" />Antes de empezar{#if ceroEnPaso}{' '}· vas por el paso {ceroEnPaso}{/if}
        </button>
        {#if quedanCerradas}
          <button type="button" class="enlace" onclick={onColocacion}>
            <Icono nombre="brujula" />¿Ya escribes algo? Busca tu punto de partida
          </button>
        {/if}
      </div>
    </div>
    <Camino {superadas} toca={toca?.id ?? null} {layout} onElegir={onLeccion} {catalogo} />
  </section>

  <section class="modos" aria-labelledby="modos-tit">
    <h2 id="modos-tit">Más formas de practicar</h2>
    <ul>
      {#each MODOS as m (m.id)}
        <li>
          <button type="button" class="modo" data-modo={m.id} onclick={() => onModo(m.id)}>
            <Icono nombre={m.icono} />
            <span class="textos">
              <span class="nombre">{m.nombre}</span><span class="sr-only">. </span>
              <span class="cuando">{m.cuando}</span>
            </span>
          </button>
        </li>
      {/each}
    </ul>
  </section>

  <!-- «Progreso» no sale en la barra hasta que hay algo que enseñar, pero es donde se
       recupera una copia: sin esto, en un equipo nuevo no habría forma de traerla. -->
  {#if !haySesiones}
    <p class="copia">
      ¿Ya practicabas en otro equipo?
      <button type="button" class="enlace" onclick={onTraerCopia}>Trae tu copia de seguridad</button>
    </p>
  {/if}
</div>

<style>
  .inicio {
    display: grid;
    align-content: start;
    gap: var(--space-4);
    width: min(calc(75rem * var(--ui-scale)), 100%);
    justify-self: center;
    padding-bottom: var(--space-4);
    min-width: 0;
    grid-template-columns: minmax(0, 1fr);
  }
  h2 { margin: 0; line-height: 1.2; }
  p { margin: 0; }
  ul { list-style: none; margin: 0; padding: 0; }
  .enlace { display: inline-flex; align-items: center; gap: var(--space-2); text-align: left; }

  .aviso {
    padding: var(--space-3) var(--space-4);
    border-left: 4px solid var(--error);
    border-radius: 0 var(--radius) var(--radius) 0;
    background: var(--error-bg);
    color: var(--error);
  }

  .saludo { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--space-3); font-size: var(--text-lg); }
  .saludo p { min-width: 0; overflow-wrap: anywhere; }
  .saludo .enlace { font-size: var(--text-base); }

  .principal {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-4) var(--space-8);
    padding: var(--space-6);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-panel);
  }
  .que { flex: 1 1 calc(24rem * var(--ui-scale)); display: grid; gap: var(--space-2); min-width: 0; }
  .principal h2 { font-size: var(--text-2xl); }
  .foco { font-size: var(--text-md); color: var(--fg-muted); max-width: 60ch; }
  .botones { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3); margin-top: var(--space-2); }
  .primario { font-size: var(--text-lg); }

  .nuevas { display: grid; gap: var(--space-2); }
  .nuevas p { font-size: var(--text-sm); font-weight: 700; color: var(--fg-muted); }
  .nuevas ul { display: grid; grid-auto-flow: column; justify-content: start; gap: var(--space-3); }
  /* Muchas teclas en dos filas: ocho en una no dejan sitio a la explicación. */
  .nuevas ul.muchas { grid-auto-flow: row; grid-template-columns: repeat(5, auto); gap: var(--space-2) var(--space-3); }
  .nuevas ul.muchas:not(:has(li:nth-child(9))) { grid-template-columns: repeat(4, auto); }
  .nuevas li { display: grid; justify-items: center; align-content: start; gap: var(--space-1); }
  /* La misma teja que la pista de la práctica: así se reconoce al llegar. */
  .nuevas .tecla {
    display: grid;
    place-items: center;
    min-width: calc(3rem * var(--ui-scale));
    height: calc(3rem * var(--ui-scale));
    padding: 0 var(--space-3);
    background: var(--dedo);
    color: var(--on-finger);
    border-radius: var(--radius);
    font-family: var(--font-key);
    font-size: var(--text-cifra);
    font-weight: 700;
    line-height: 1;
  }
  .nuevas .tecla.larga { font-size: var(--text-base); }
  .dedo { width: min-content; min-width: calc(4.25rem * var(--ui-scale)); text-align: center; font-size: var(--text-xs); line-height: 1.2; color: var(--fg-muted); }

  .camino { display: grid; gap: var(--space-3); min-width: 0; }
  .cabecera { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--space-4); }
  .cabecera h2, .modos h2 { font-size: var(--text-xl); }
  .avance { color: var(--fg-muted); }
  .enlaces { display: flex; flex-wrap: wrap; margin-left: auto; }

  .modos { display: grid; gap: var(--space-3); margin-top: var(--space-2); }
  .modos ul {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(16rem * var(--ui-scale))), 1fr));
    gap: var(--space-3);
  }
  .modos li { display: grid; }
  .modo {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-4);
    text-align: left;
    border-radius: var(--radius-card);
    font-size: var(--text-md);
  }
  .modo > :global(.icono) { color: var(--accent-ink); }
  .textos { display: grid; gap: var(--space-1); min-width: 0; line-height: 1.3; }
  .nombre { font-weight: 700; }
  .cuando { font-size: var(--text-base); font-weight: 400; line-height: 1.4; color: var(--fg-muted); }

  .copia { color: var(--fg-muted); }

  /* Con la letra grande lo que manda es que se vea lo que toca con su botón. Las
     teclas se quedan en su letra: el dedo lo dice la práctica, una a una. */
  :global(.app.compacta) .inicio { gap: var(--space-3); }
  :global(.app.compacta) .principal { padding: var(--space-3) var(--space-4); gap: var(--space-2) var(--space-6); }
  :global(.app.compacta) .principal h2 { font-size: var(--text-xl); }
  :global(.app.compacta) .foco { font-size: var(--text-base); line-height: 1.35; }
  :global(.app.compacta) .nuevas ul, :global(.app.compacta) .nuevas ul.muchas { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  :global(.app.compacta) .nuevas .tecla { --ajuste-acento: 0.8; min-width: calc(2rem * var(--ui-scale)); height: calc(2rem * var(--ui-scale)); padding: 0 var(--space-2); }
  :global(.app.compacta) .dedo {
    position: absolute; width: 1px; min-width: 0; height: 1px;
    overflow: hidden; clip-path: inset(50%);
  }
  @media (max-height: 700px) {
    :global(.app.compacta) .principal .foco { display: none; }
  }
  @media (forced-colors: active) {
    .nuevas .tecla { border: 1px solid CanvasText; background: Canvas; color: CanvasText; }
  }
</style>
