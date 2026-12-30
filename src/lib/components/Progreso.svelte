<script lang="ts">
  import {
    formatearDuracion, resumirEvolucion, resumirGlobal, resumirLecciones, type Sesion,
  } from "../storage/progreso";
  import { resumirDificultad } from "../storage/dificultad";
  import { tituloRetirada } from "../storage/equivalencias";
  import {
    FILA_DISPONIBLE, leccionesSuperadas, OBJETIVO_PANEL,
  } from "../storage/objetivos";
  import { catalogo } from "../lecciones/catalogo";
  import { ES_ISO, type Layout } from "../keyboard/layouts";
  import { comparacionPropia, fraseResumen, serieGrafica, teclasConSoltura, teclasHasta } from "../storage/comparacion";
  import GraficaEvolucion from "./GraficaEvolucion.svelte";
  import MapaTeclas from "./MapaTeclas.svelte";
  import { nombreModo } from "../lecciones/modos";
  import { esIdPropio, ID_FLUIDEZ, ID_PRACTICA_CONTINUA, ID_REFUERZO, ID_REFUERZO_SUELTO, ID_TEXTO_PROPIO } from "../lecciones/ids";
  import type { LeccionPropia } from "../lecciones/personalizadas";
  import type { Lesson } from "../lecciones/tipos";
  import type { EstadoTecla } from "../keyboard/dominio";
  import { generarEjercicioRefuerzo, grupoDeTecla, type EjercicioRefuerzo } from "../refuerzo";

  interface Props {
    sesiones: readonly Sesion[];
    lecciones: readonly Lesson[];
    /** Las del alumno, lápidas incluidas: de ahí sale el nombre de lo ya borrado. */
    leccionesPropias?: readonly LeccionPropia[];
    /** Avisa de que falló SQLite en entorno de escritorio y se degradó a local. */
    errorAlmacen?: boolean;
    /** Sesiones guardadas durante un fallo de la base de datos y ya traspasadas. */
    recuperadas?: number;
    teclas?: ReadonlyMap<string, EstadoTecla>;
    /** El curso que se está siguiendo: el refuerzo solo pide lo que se ha visto en él. */
    cursoActual?: string;
    onPracticarRefuerzo?: (ejercicio: EjercicioRefuerzo) => void;
    onGestionarLecciones?: () => void;
    /** Cerrar esto y ponerse a practicar lo que toca. */
    onIrAPracticar?: () => void;
    /** Para saber qué teclas pide lo ya abierto; ES-ISO si no se dice. */
    layout?: Layout;
    /** La lección del temario en curso, para marcar su fila; null si no hay. */
    leccionActual?: string | null;
    /** Tono con celebración: la cifra de la semana lleva su color. */
    celebra?: boolean;
  }

  let {
    sesiones,
    lecciones,
    leccionesPropias = [],
    errorAlmacen = false,
    recuperadas = 0,
    teclas = new Map(),
    cursoActual,
    onPracticarRefuerzo,
    onGestionarLecciones,
    onIrAPracticar,
    layout = ES_ISO,
    leccionActual = null,
    celebra = false,
  }: Props = $props();

  const porLeccion = $derived(resumirLecciones(sesiones));
  /** Cuánto costó superar cada lección, sin el repaso posterior a lograrlo. */
  const dificultad = $derived(resumirDificultad(sesiones));
  const superadas = $derived(leccionesSuperadas(sesiones));
  const global = $derived(resumirGlobal(sesiones));
  const evolucion = $derived(resumirEvolucion(sesiones));
  const hayQueRepasar = $derived([...teclas.values()].some((e) => grupoDeTecla(e) === 'repasar'));
  const idsActuales = $derived(new Set(lecciones.map((l) => l.id)));
  const conSoltura = $derived(teclasConSoltura(teclas).length);
  /** De las practicadas y las que pide lo abierto: lo que aún no se ha enseñado no cuenta en contra. */
  const totalTeclas = $derived(new Set([
    ...teclas.keys(), ...teclasHasta(catalogo.ultimaDisponible(superadas, cursoActual).id, layout),
  ]).size);
  const practicadas = $derived(lecciones.filter((l) => porLeccion.has(l.id)));
  /** Contra medias y contra los comienzos, nunca contra la última sesión. */
  const comparacion = $derived(comparacionPropia(sesiones));
  const serie = $derived(serieGrafica(evolucion.dias));

  /**
   * Los modos de práctica también salen aquí abajo, pero no son lecciones retiradas.
   * Un `Map` y no un objeto: el id viene de los datos, y con uno de una copia dañada
   * como «constructor» un objeto contestaría con lo que hereda de `Object.prototype`.
   */
  const MODOS_PRACTICA: ReadonlyMap<string, string> = new Map([
    [ID_PRACTICA_CONTINUA, nombreModo("continua")],
    [ID_FLUIDEZ, nombreModo("fluidez")],
    [ID_TEXTO_PROPIO, nombreModo("propio")],
    [ID_REFUERZO, "Practicar unas teclas"],
    [ID_REFUERZO_SUELTO, "Practicar una tecla suelta"],
  ]);

  /**
   * Lo practicado en versiones anteriores en lecciones que ya no existen. Se
   * enseña aparte en vez de esconderlo: sale en los totales, así que si no
   * apareciera en ninguna fila los números no cuadrarían y parecería un fallo.
   */
  const retiradas = $derived(
    [...porLeccion.values()]
      .filter((r) => !idsActuales.has(r.leccion) && !esIdPropio(r.leccion))
      .sort((a, b) => (a.ultimaEn < b.ultimaEn ? 1 : -1)),
  );
  /**
   * Las lecciones del alumno van aparte: no son temario y no tienen objetivo. Una
   * ya borrada sigue aquí con su nombre, porque sigue en los totales; si esa fila
   * falta (una copia antigua, datos dañados) se dice sin más que no se conoce.
   */
  const conPropias = $derived(
    [...porLeccion.values()]
      .filter((r) => esIdPropio(r.leccion))
      .map((r) => {
        const l = leccionesPropias.find((x) => x.id === r.leccion);
        return { r, titulo: l?.titulo ?? "Lección sin nombre", borrada: !l || l.borradaEn !== null };
      })
      .sort((a, b) => (a.r.ultimaEn < b.r.ultimaEn ? 1 : -1)),
  );
  const fecha = (iso: string) =>
    new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });

  /** Un botón que no hace nada no se distingue de uno roto, así que se dice por qué. */
  let sinRefuerzo = $state(false);

  function iniciarRefuerzo(): void {
    if (!onPracticarRefuerzo) return;
    const ej = generarEjercicioRefuerzo(teclas, new Set(porLeccion.keys()), layout, cursoActual);
    sinRefuerzo = ej === null;
    if (ej) onPracticarRefuerzo(ej);
  }
</script>

<!-- El título lo pone el panel: dos seguidos y una caja dentro de otra eran ruido. -->
<section class="progreso" aria-label="Tu progreso">
  {#if errorAlmacen}
    <p class="nota aviso aviso-error" role="alert">
      No se ha podido abrir la base de datos de este equipo. Mientras tanto, tu
      progreso se guarda en un almacén provisional de la aplicación.
    </p>
  {/if}

  {#if global.sesiones === 0}
    <MapaTeclas {layout} teclas={new Map()} />
    <p class="resumen vacio">Aquí se irán encendiendo tus teclas.</p>
    {#if onIrAPracticar}
      <button class="primario empezar" onclick={onIrAPracticar}>Empezar a practicar</button>
    {/if}
  {:else}
    <!-- Primera vista: la frase, el mapa, tres cifras y qué hacer ahora. Cabe entera a
         1280x800; lo demás va debajo, y el detalle plegado. -->
    <p class="resumen">{fraseResumen({ superadas: superadas.size, lecciones: lecciones.length, conSoltura })}</p>

    <MapaTeclas {layout} {teclas} />

    <div class="pie">
      <!-- La semana lleva el color de la celebración cuando el tono lo pide; la cifra y
           su texto dicen lo mismo sin él. Una semana sin práctica no se echa en cara. -->
      <dl class="global">
        <div><dt>Teclas con soltura</dt><dd>{conSoltura} <small>de {totalTeclas}</small></dd></div>
        {#if evolucion.diasEstaSemana > 0}
          <div class:constancia={celebra}><dt>Esta semana</dt><dd>{evolucion.diasEstaSemana} <small>{evolucion.diasEstaSemana === 1 ? 'día' : 'días'}</small></dd></div>
        {/if}
        <div><dt>Tiempo practicando</dt><dd>{formatearDuracion(global.msTotales)}</dd></div>
      </dl>
      {#if hayQueRepasar && onPracticarRefuerzo}
        <button type="button" class="primario btn-refuerzo" onclick={iniciarRefuerzo}>Practicar las que cuestan</button>
      {:else if onIrAPracticar}
        <button type="button" class="primario" onclick={onIrAPracticar}>Seguir practicando</button>
      {/if}
    </div>
    <!-- Siempre en el DOM: un lector de pantalla solo anuncia una región que ya existía. -->
    <div role="status" class="estado-refuerzo">
      {#if sinRefuerzo}
        <p class="nota aviso">
          Todavía no hay palabras para practicar estas teclas. Saldrán a medida
          que avances por las lecciones.
        </p>
      {/if}
    </div>

    {#if recuperadas > 0}
      <p class="nota aviso recuperadas">
        {recuperadas === 1
          ? 'Se ha recuperado una práctica que se guardó'
          : `Se han recuperado ${recuperadas} prácticas que se guardaron`}
        de forma provisional mientras la base de datos de este equipo no estaba disponible.
      </p>
    {/if}

    {#if comparacion.length > 0}
      <section class="seccion-bloque" aria-labelledby="titulo-comparacion">
        <h3 id="titulo-comparacion">Frente a tus comienzos</h3>
        <ul class="comparacion">
          {#each comparacion as frase (frase)}<li>{frase}</li>{/each}
        </ul>
      </section>
    {/if}

    <!-- La gráfica dice la tendencia de un vistazo; su alternativa en tabla está en el detalle. -->
    <GraficaEvolucion dias={serie} />

    <details class="detalle">
      <summary>Ver el detalle</summary>
      <div class="dentro">
        <dl class="totales">
          <div><dt>Prácticas terminadas</dt><dd>{global.sesiones}</dd></div>
          <div><dt>Días practicados</dt><dd>{evolucion.diasPracticados}</dd></div>
          <div><dt>Mejor marca</dt><dd>{global.mejorPpm > 0 ? `${global.mejorPpm} ppm` : 'todavía sin marca'}</dd></div>
        </dl>

        {#if practicadas.length + retiradas.length > 0}
        <!-- El umbral se explica una vez, aquí, y siempre con la frase de objetivos.ts. -->
        <p class="nota subtitulo">{OBJETIVO_PANEL}</p>

        <!-- Al 200% las seis columnas no caben en el panel. Que se desplace la
             tabla dentro de su caja, no que se recorten la marca y la fecha. -->
        <!-- Enfocable porque no tiene nada enfocable dentro y se desplaza de lado: sin
             esto, en WebKit no habría forma de hacerlo con el teclado. -->
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div class="tabla" role="region" aria-label="Marca por lección" tabindex="0">
          <table>
          <caption class="sr-only">Marca por lección</caption>
          <thead>
            <tr>
              <th scope="col">Lección</th>
              <th scope="col">Prácticas</th>
              <th scope="col">Hasta superar</th>
              <th scope="col">Mejor</th>
              <th scope="col">Última</th>
              <th scope="col">Cuándo</th>
            </tr>
          </thead>
          <tbody>
            {#each practicadas as l (l.id)}
              {@const r = porLeccion.get(l.id)!}
              {@const d = dificultad.get(l.id)}
              {@const estado = !catalogo.estaDesbloqueada(l.id, superadas) ? 'cerrada' : superadas.has(l.id) ? 'superada' : 'abierta'}
              <tr class:actual={leccionActual === l.id}>
                <!-- La insignia acompaña a la etiqueta escrita: no es lo único que dice
                     el estado. Y la fila en curso lo dice con texto, no solo con el fondo. -->
                <th scope="row"><span class="fila-tit"><span class="insignia {estado}" aria-hidden="true">{estado === 'superada' ? '✓' : estado === 'abierta' ? '›' : ''}</span><span class="nombre">{l.title}{#if leccionActual === l.id}{' '}<span class="aqui">Estás aquí</span>{/if}</span></span><small class="con-insignia">{estado === 'cerrada' ? 'Se abre al superar la anterior' : estado === 'superada' ? 'Superada' : FILA_DISPONIBLE}</small></th>
                <td>{r.intentos}</td>
                <td>
                  {#if d}
                    {d.intentosHastaSuperar}{#if !d.superada}{' '}<span class="nota">sin superar</span>{/if}
                  {:else}—{/if}
                </td>
                <td>
                  {#if r.mejorPpm > 0}
                    <strong>{r.mejorPpm}</strong> ppm · {r.mejorPct}%
                  {:else}
                    <span class="nota">sin marca todavía</span>
                  {/if}
                </td>
                <td>{r.ultimaPpm} ppm · {r.ultimaPct}%</td>
                <td>{fecha(r.ultimaEn)}</td>
              </tr>
            {/each}
            {#each retiradas as r (r.leccion)}
              <tr class="retirada">
                <th scope="row">
                  {#if MODOS_PRACTICA.has(r.leccion)}
                    {MODOS_PRACTICA.get(r.leccion)}
                    <small>práctica libre</small>
                  {:else}
                    {tituloRetirada(r.leccion) ?? r.leccion}
                    <small>lección retirada</small>
                  {/if}
                </th>
                <td>{r.intentos}</td>
                <!-- Ni la práctica libre ni las retiradas tienen objetivo que
                     superar; el porqué está en `storage/dificultad.ts`. -->
                <td>—</td>
                <td>
                  {#if r.mejorPpm > 0}
                    <strong>{r.mejorPpm}</strong> ppm · {r.mejorPct}%
                  {:else}
                    <span class="nota">sin marca todavía</span>
                  {/if}
                </td>
                <td>{r.ultimaPpm} ppm · {r.ultimaPct}%</td>
                <td>{fecha(r.ultimaEn)}</td>
              </tr>
            {/each}
          </tbody>
          </table>
        </div>

        {#if retiradas.some((r) => !MODOS_PRACTICA.has(r.leccion))}
          <p class="nota">
            Las lecciones retiradas son de una versión anterior de LibreType. El
            temario cambió, pero lo que practicaste sigue contando aquí.
          </p>
        {/if}

        <p class="nota">
          Aquí salen solo las lecciones que has practicado; el camino entero está en Inicio.
          Solo cuentan para la marca las prácticas con al menos un 90% de precisión,
          sin prisa: ir rápido con muchos fallos no es escribir mejor.
        </p>

        <p class="nota">
          «Hasta superar» cuenta las prácticas que hicieron falta para superar cada lección la
          primera vez: seguir practicando una lección ya superada no suma ahí. Es lo
          que permite ver cuál está costando más que las demás. Si faltan prácticas
          antiguas en el historial, el recuento puede ser menor que el real.
        </p>
        {/if}

        {#if conPropias.length > 0}
          <section class="seccion-bloque" aria-labelledby="titulo-propias">
            <div class="cab-bloque">
              <h3 id="titulo-propias">Tus lecciones</h3>
              {#if onGestionarLecciones}
                <button type="button" onclick={onGestionarLecciones}>Gestionar</button>
              {/if}
            </div>
            <p class="nota">
              Cuentan en las prácticas y en el tiempo, y cada una tiene su marca. No
              abren otras lecciones, ni fijan la mejor marca, ni entran en la media
              diaria, ni hacen que el teclado retire letras.
            </p>
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div class="tabla" role="region" aria-label="Marca por lección tuya" tabindex="0">
              <table>
                <caption class="sr-only">Marca por lección tuya</caption>
                <thead>
                  <tr>
                    <th scope="col">Lección</th>
                    <th scope="col">Prácticas</th>
                    <th scope="col">Mejor</th>
                    <th scope="col">Última</th>
                    <th scope="col">Cuándo</th>
                  </tr>
                </thead>
                <tbody>
                  {#each conPropias as { r, titulo, borrada } (r.leccion)}
                    <tr>
                      <th scope="row">{titulo}{#if borrada}<small>lección borrada</small>{/if}</th>
                      <td>{r.intentos}</td>
                      <td>
                        {#if r.mejorPpm > 0}
                          <strong>{r.mejorPpm}</strong> ppm · {r.mejorPct}%
                        {:else}
                          <span class="nota">sin marca todavía</span>
                        {/if}
                      </td>
                      <td>{r.ultimaPpm} ppm · {r.ultimaPct}%</td>
                      <td>{fecha(r.ultimaEn)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </section>
        {/if}

        {#if evolucion.dias.length > 0}
          <section class="seccion-bloque" aria-labelledby="titulo-evolucion">
            <h3 id="titulo-evolucion">Día a día</h3>
            <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
            <div class="tabla" role="region" aria-label="Evolución por días" tabindex="0">
              <table>
                <caption class="sr-only">Evolución de velocidad y práctica por día</caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha</th>
                    <th scope="col">Prácticas</th>
                    <th scope="col">Mejor</th>
                    <th scope="col">Media</th>
                    <th scope="col">Tiempo</th>
                  </tr>
                </thead>
                <tbody>
                  {#each [...evolucion.dias].reverse() as d (d.fecha)}
                    <tr>
                      <th scope="row">{fecha(d.fecha)}</th>
                      <td>{d.sesiones}</td>
                      <td>
                        {#if d.mejorPpm > 0}
                          <strong>{d.mejorPpm}</strong> ppm
                        {:else}
                          <span class="nota">sin marca todavía</span>
                        {/if}
                      </td>
                      <td>
                        {#if d.comparables > 0}
                          {d.ppmMedia} ppm · {d.pctMedio}%
                        {:else}
                          <!-- También el refuerzo con texto repetido, que no lo escribió el alumno. -->
                          <span class="nota">solo textos a medida</span>
                        {/if}
                      </td>
                      <td>{formatearDuracion(d.msTotales)}</td>
                    </tr>
                  {/each}
                </tbody>
              </table>
            </div>
          </section>
        {/if}
      </div>
    </details>
  {/if}
</section>

<style>
  /* El panel ya es la tarjeta: aquí dentro no hay otra caja alrededor. */
  .progreso {
    display: grid;
    gap: var(--space-4);
    /* Sin esto, una tabla ancha estira la rejilla en vez de desplazarse en su caja. */
    min-width: 0;
    grid-template-columns: minmax(0, 1fr);
  }
  .vacio { text-align: center; }
  .empezar { justify-self: center; }

  .resumen { margin: 0; font-size: var(--text-lg); line-height: 1.4; overflow-wrap: anywhere; }
  .comparacion { margin: 0; padding-left: var(--space-4); display: grid; gap: var(--space-1); }

  /* Las cifras y qué hacer ahora, en una fila mientras quepan. */
  .pie { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-3) var(--space-6); }

  /* Tarjetas de cifra: hundidas, con la cifra grande y su unidad al lado. */
  .global {
    flex: 1 1 calc(30rem * var(--ui-scale));
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-3);
    margin: 0;
  }
  .global div {
    flex: 1 1 calc(9rem * var(--ui-scale));
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: var(--space-1);
    padding: var(--space-3) var(--space-4);
    background: var(--surface-sunken);
    border-radius: var(--radius);
  }
  .global div.constancia { background: var(--celebracion-soft); }
  .global dt { font-size: var(--text-sm); color: var(--fg-muted); }
  .global .constancia dt { color: var(--fg); }
  .global dd {
    margin: 0;
    font-size: var(--text-xl);
    font-weight: 700;
    line-height: 1.1;
    font-variant-numeric: tabular-nums;
  }
  .global small { font-size: var(--text-sm); font-weight: 400; color: var(--fg-muted); }
  .global .constancia small { color: var(--fg); }

  /* El detalle va plegado: es para quien lo busca, no lo que hay que leer. */
  .detalle { border-top: 1px solid var(--border); min-width: 0; }
  .dentro { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-4); }
  .totales { margin: 0; display: flex; flex-wrap: wrap; gap: var(--space-1) var(--space-6); }
  .totales div { display: flex; gap: var(--space-2); }
  .totales dt { color: var(--fg-muted); }
  .totales dd { margin: 0; font-weight: 700; }

  .tabla {
    overflow-x: auto;
    border: 1px solid var(--border);
    border-radius: var(--radius);
  }
  /* Se puede enfocar para desplazarla con las flechas, y eso tiene que verse. */
  .tabla:focus-visible { outline-offset: -3px; }
  table { border-collapse: collapse; width: 100%; font-variant-numeric: tabular-nums; }
  caption { text-align: left; }
  th, td {
    text-align: left;
    padding: var(--space-2) var(--space-3);
    border-bottom: 1px solid var(--border);
  }
  tbody tr:last-child > * { border-bottom: 0; }
  /* Las cifras no se parten: «22 ppm · 96%» en dos líneas cuesta más de leer. */
  td { white-space: nowrap; }
  /* Con la letra grande no caben ni así; mejor partidas que desplazar de lado. */
  :global(.compacta) td { white-space: normal; }
  :global(.compacta) th, :global(.compacta) td { padding: var(--space-1) var(--space-2); }
  thead th {
    font-size: var(--text-sm);
    color: var(--fg-muted);
    font-weight: 700;
    background: var(--surface-sunken);
  }
  tbody th { font-weight: 500; }
  /* Las retiradas se distinguen por su etiqueta, no por el borde: la línea más gruesa solo
     separa el bloque del temario de ahora, no una fila de la siguiente. */
  .retirada { border-top: 2px solid var(--border); }
  .retirada + .retirada { border-top: 0; }
  /* Debajo del nombre: en línea se pegaban los dos, «Fila de reposoSuperada». */
  tbody th small {
    display: block;
    font-size: var(--text-sm);
    font-weight: 400;
    color: var(--fg-muted);
  }
  /* Alineada con el nombre, no con la insignia. */
  tbody th small.con-insignia { padding-left: calc(1.75 * var(--text-xs) + var(--space-2)); }
  .fila-tit { display: flex; align-items: center; gap: var(--space-2); }
  .nombre { min-width: 0; }

  /* Insignia redonda del estado de la lección: ✓ superada, › abierta y vacía
     con borde si sigue cerrada. Siempre con la etiqueta escrita debajo. */
  .insignia {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 1.75em;
    height: 1.75em;
    border-radius: 50%;
    font-size: var(--text-xs);
    font-weight: 700;
    line-height: 1;
    border: 2px solid var(--border-strong);
  }
  .insignia.superada { background: var(--ok); border-color: var(--ok); color: var(--surface); }
  .insignia.abierta { background: var(--accent); border-color: var(--accent); color: var(--accent-fg); }
  .insignia.cerrada { background: transparent; }

  /* La fila en curso se marca con fondo y con el texto «Estás aquí». */
  tr.actual > * { background: var(--accent-soft); color: var(--fg); }
  tr.actual small, tr.actual .nota { color: var(--fg); }
  .aqui {
    display: inline-block;
    font-size: var(--text-xs);
    font-weight: 700;
    padding: 0 var(--space-2);
    border-radius: var(--radius-chip);
    background: var(--accent);
    color: var(--accent-fg);
    white-space: nowrap;
  }

  .nota { margin: 0; font-size: var(--text-sm); color: var(--fg-muted); }
  .aviso {
    background: var(--pending-bg);
    color: var(--pending);
    border-left: 4px solid var(--pending);
    padding: var(--space-2) var(--space-3);
    border-radius: 0 var(--radius) var(--radius) 0;
  }
  .aviso-error {
    background: var(--error-bg);
    color: var(--error);
    border-left: 4px solid var(--error);
  }
  .seccion-bloque {
    display: grid;
    gap: var(--space-3);
    margin-top: var(--space-2);
    align-content: start;
  }
  /* Vacía compensa el `gap`; con `display: none` dejaría de anunciar. */
  .estado-refuerzo:not(:has(p)) { margin-bottom: calc(-1 * var(--space-4)); }
  .seccion-bloque h3 {
    font-size: var(--text-lg);
    margin: 0;
  }
  .cab-bloque {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: var(--space-2);
    flex-wrap: wrap;
  }
  @media (forced-colors: active) {
    .global div { border: 1px solid CanvasText; }
    .insignia { forced-color-adjust: none; border-color: CanvasText; background: Canvas; color: CanvasText; }
    /* La superada sale de los tokens (CanvasText con la marca en Canvas); la
       disponible conservaba el acento del tema: va en Highlight, como la tecla
       siguiente. Sin placa, por el forced-color-adjust de arriba. */
    .insignia.abierta { background: Highlight; border-color: Highlight; color: HighlightText; }
    tr.actual > * { background: Canvas; }
    .aqui { border: 1px solid CanvasText; }
  }
</style>
