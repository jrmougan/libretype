<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import BarraSuperior from './lib/components/BarraSuperior.svelte';
  import DatosYPersonas from './lib/components/DatosYPersonas.svelte';
  import Drill from './lib/components/Drill.svelte';
  import EditorTextoPropio from './lib/components/EditorTextoPropio.svelte';
  import EscenaRota from './lib/components/EscenaRota.svelte';
  import Inicio from './lib/components/Inicio.svelte';
  import LeccionCero from './lib/components/LeccionCero.svelte';
  import LeccionesPropias from './lib/components/LeccionesPropias.svelte';
  import PanelAjustes from './lib/components/PanelAjustes.svelte';
  import Presentacion from './lib/components/Presentacion.svelte';
  import PanelSuperpuesto from './lib/components/PanelSuperpuesto.svelte';
  import Progreso from './lib/components/Progreso.svelte';
  import PruebaColocacion from './lib/components/PruebaColocacion.svelte';
  import QuienPractica from './lib/components/QuienPractica.svelte';
  import ResultadoLeccion from './lib/components/ResultadoLeccion.svelte';
  import SelectConfirmado from './lib/components/SelectConfirmado.svelte';
  import SelectorTono from './lib/components/SelectorTono.svelte';
  import TarjetaPausa, { type Pregunta } from './lib/components/TarjetaPausa.svelte';
  import TamanoTexto from './lib/components/TamanoTexto.svelte';
  import { escucharAtajosTamano } from './lib/tamano';
  import { obtenerLayout } from './lib/keyboard/layouts';
  import { catalogo } from './lib/lecciones/catalogo';
  import { generarCalentamiento } from './lib/lecciones/calentamiento';
  import { ejercicioDe, resolverLeccion, ultimaConocida, type Seleccion } from './lib/lecciones/ejercicio';
  import { prepararColocacion, trasParte, type Colocacion } from './lib/lecciones/colocacion';
  import { generarTanda, ritmoReferencia, valorarTanda } from './lib/lecciones/fluidez';
  import { semillaNueva, textoDeIntento } from './lib/lecciones/generador';
  import { cuentaParaDominio, esIdPropio } from './lib/lecciones/ids';
  import { nombreModo, type Modo } from './lib/lecciones/modos';
  import { LIMITES, type Borrador, type LeccionPropia } from './lib/lecciones/personalizadas';
  import { caracteresEscribibles, normalizarTextoLibre } from './lib/lecciones/texto';
  import { charDeCodigo, generarRefuerzoDeTeclas, type EjercicioRefuerzo } from './lib/refuerzo';
  import { Descanso } from './lib/descanso.svelte';
  import { Intento, sesionDe } from './lib/intento.svelte';
  import type { Stats } from './lib/keyboard/engine';
  import { mapaDeDominio } from './lib/keyboard/dominio';
  import {
    abrirAlmacen, buscarPerfil, cargarDatos, PERFIL_PRINCIPAL,
    type Almacen, type ModoImportacion, type Perfil, type ResultadoRestauracion,
  } from './lib/storage/almacen';
  import { guardarFichero } from './lib/ficheros';
  import { cargarRecuerdos, olvidarPerfil, olvidarPractica, recordar, SIN_RECUERDOS, type Recuerdos } from './lib/recuerdos';
  import { leerPolitica } from './lib/politica';
  import { decidirResultado, type DatosResultado, type Destino, type VolverA } from './lib/resultado';
  import { teclasConSoltura } from './lib/storage/comparacion';
  import { leccionesOxidadas } from './lib/storage/repaso';
  import { esRecord, resumirLecciones, type Sesion } from './lib/storage/progreso';
  import { leccionesSuperadas, seguidosSinLlegar } from './lib/storage/objetivos';
  import {
    aplicar, cargar, guardar as guardarPrefs, PALABRAS_POR_LONGITUD, palabrasPorTexto, POR_DEFECTO,
    type Preferencias, type Tono,
  } from './lib/preferencias';
  import { vozDe } from './lib/voz';
  import { crearSonido } from './lib/sonido';
  import {
    crearActualizador, detectarEntorno,
    type Actualizador, type EstadoActualizacion,
  } from './lib/actualizacion';

  /**
   * Preferencias de interfaz. Se cargan de disco antes del primer pintado para
   * que quien necesita el texto al 200% no vea un parpadeo al 100%.
   */
  const prefsIniciales = typeof localStorage === 'undefined' ? { ...POR_DEFECTO } : cargar();
  let prefs = $state<Preferencias>(prefsIniciales);

  /** Sintetizado con WebAudio y apagado por defecto: ver `lib/sonido.ts`. */
  const sonido = crearSonido();

  /** Solo hay un panel superpuesto a la vez. */
  let panel = $state<'ajustes' | 'progreso' | 'lecciones' | null>(null);
  /** Con qué sección se abre Ajustes: «Ver mejor» salvo si se viene a traer una copia. */
  let seccionAjustes = $state<'ver' | 'equipo'>('ver');
  /** Restaurando una copia: el panel que dirá cómo ha ido no se puede cerrar. */
  let importando = $state(false);
  /** Con qué se abre el formulario de «Tus lecciones», si viene de otro sitio. */
  let borradorPanel = $state<Partial<Borrador> | null>(null);

  let layout = $state(obtenerLayout(prefsIniciales.layout));
  let leccionId = $state(catalogo.primera.id);
  let refuerzo = $state<EjercicioRefuerzo | null>(null);
  /** De dónde salió ese refuerzo, para volver ahí al acabarlo. */
  let volverA = $state<VolverA>('leccion');
  /**
   * Texto del intento en curso cuando no es el revisado a mano: a partir del
   * segundo intento de una lección del temario se genera uno nuevo cada vez
   * (`lecciones/generador.ts`). `null` es el texto de la lección.
   */
  let textoIntento = $state<string | null>(null);
  let numIntento = $state(0);
  /**
   * Por dónde va una lección del temario: se presentan sus teclas, se prueban en un
   * calentamiento que no cuenta para nada, se dan por conocidas y se escribe el texto.
   * Solo la primera vez; después se entra directamente al texto.
   */
  let etapaLeccion = $state<'presentacion' | 'calentamiento' | 'conocidas' | 'texto'>('texto');
  let progresoCargado = $state(false);
  /** Lo que se lleva de este intento, y la única forma de tirarlo o guardarlo. */
  const intento = new Intento();
  let drill = $state<ReturnType<typeof Drill> | null>(null);
  let dialogo = $state<ReturnType<typeof PanelSuperpuesto> | null>(null);
  let panelLecciones = $state<ReturnType<typeof LeccionesPropias> | null>(null);

  let almacen = $state<Almacen | null>(null);
  let sesiones = $state<Sesion[]>([]);
  /** Lecciones del alumno, lápidas incluidas: el histórico aún las nombra. */
  let propias = $state<LeccionPropia[]>([]);
  let tipoAlmacen = $state<'sqlite' | 'local'>('local');
  let errorAlmacen = $state(false);
  /**
   * 'inicio' es donde se abre y a donde se vuelve de todo. 'perfil' pregunta quién
   * practica y solo sale con más de un perfil; 'tono', solo la primera vez; 'cero' es la
   * colocación de manos; el resto son formas de practicar.
   */
  let vista = $state<'inicio' | 'perfil' | 'tono' | 'cero' | 'leccion' | 'continua' | 'propio' | 'fluidez' | 'colocacion'>('inicio');
  let inicio = $state<ReturnType<typeof Inicio> | null>(null);
  /** La escena no se ha podido pintar: lo que se enseña es la salida de emergencia. */
  let escenaRota = $state(false);
  /** Lo que se está preguntando en la tarjeta de pausa antes de tirar el intento. */
  let pregunta = $state<Pregunta>(null);
  /** Lo que se hará si se contesta que sí a cambiar de texto. */
  let alCambiarDeTexto: () => void = () => {};
  /** El control que recibió el primer clic: ver `alBajarRaton`. */
  let primerControl: Element | null = null;

  /** Los perfiles de este equipo y cuál está practicando. Ver `storage/almacen.ts`. */
  let perfiles = $state<Perfil[]>([]);
  let perfilActivo = $state(PERFIL_PRINCIPAL);
  const aliasActivo = $derived(perfiles.find((p) => p.id === perfilActivo)?.alias ?? '');

  /** Lo que se recuerda de quien practica y no es progreso. Ver `lib/recuerdos.ts`. */
  let recuerdos = $state.raw<Recuerdos>(SIN_RECUERDOS);

  /** La prueba de colocación en curso; solo cuenta mientras `vista` es 'colocacion'. */
  let colocacion = $state<Colocacion | null>(null);
  /** Alguna parte de esa prueba no se guardó: que la siguiente sí no lo arregla. */
  let errorColocacion = $state(false);

  /** Tandas de fluidez: el texto, la clave para rehacer la práctica y el ritmo con el que se compara. */
  let textoFluidez = $state('');
  let fluidezKey = $state(0);
  let ritmoFluidez = $state<number | null>(null);

  /** Variables para Práctica continua (Issue #19) */
  let nivelPractica = $state(catalogo.primera.id);
  let textoContinua = $state(
    catalogo.textoPractica(catalogo.primera.id, palabrasPorTexto(prefsIniciales.longitudTexto)),
  );
  let continuaKey = $state(0);

  /** Variables para Texto propio (Issue #19) */
  let textoPropio = $state('');
  let textoPropioActivo = $state('');
  let enEdicionPropio = $state(true);
  let errorTextoPropio = $state('');
  let propioKey = $state(0);

  const dominios = $derived(
    prefs.ayudaTeclado === 'siempre' ? new Map<string, number>() : mapaDeDominio(intento.teclas),
  );
  const aprendidas = $derived(teclasConSoltura(intento.teclas).length);

  /**
   * Actualizaciones. Fuera del escritorio no hay nada que hacer, así que el
   * actualizador se queda en null y la barra no enseña nada.
   */
  let actualizador = $state<Actualizador | null>(null);
  let estadoAct = $state<EstadoActualizacion>({ fase: 'inactivo' });
  /** 'deb' o 'rpm' cuando el paquete lo gestiona apt o dnf, y 'politica' cuando lo apagó quien administra el equipo. */
  let gestorDelSistema = $state<'deb' | 'rpm' | 'politica' | null>(null);
  /**
   * En la barra solo aparecen las tres fases que piden algo de la persona.
   * «Buscando», «al día» y los errores viven en Ajustes: son la respuesta a
   * una pregunta que se hace allí, y aquí competirían por sitio con las
   * métricas de la lección.
   */
  const avisoActualizacion = $derived(
    estadoAct.fase === 'disponible' || estadoAct.fase === 'descargando' || estadoAct.fase === 'lista'
      ? estadoAct
      : null,
  );

  const porLeccion = $derived(resumirLecciones(sesiones));
  const superadas = $derived(leccionesSuperadas(sesiones));
  /** Con alguna sesión, superadas o no: lo que ya se ha visto, y no solo lo que está abierto. */
  const practicadas = $derived(new Set(porLeccion.keys()));
  const voz = $derived(vozDe(prefs.tono));

  /** Solo el temario habla de objetivos, desbloqueos y lección siguiente. */
  const enTemario = $derived(vista === 'leccion' && !refuerzo && catalogo.tiene(leccionId));
  const calentando = $derived(enTemario && etapaLeccion === 'calentamiento');
  /** Se están enseñando las teclas de la lección: no hay nada que teclear. */
  const presentada = $derived(
    enTemario && (etapaLeccion === 'presentacion' || etapaLeccion === 'conocidas')
      ? (catalogo.leccion(leccionId) ?? null) : null,
  );
  const accionDrill = $derived(
    calentando ? { texto: 'Ir al texto', onclick: () => void irAEtapa('texto') }
      : enTemario && catalogo.leccion(leccionId)?.nuevas
        ? { texto: 'Ver las teclas', onclick: verTeclas } : null,
  );

  /** Lo que se está tecleando, venga de donde venga. */
  const seleccion = $derived<Seleccion>(
    vista === 'continua'
      ? { tipo: 'continua', texto: textoContinua, intento: continuaKey }
      : vista === 'colocacion' && colocacion
        ? {
          tipo: 'colocacion', parte: colocacion.partes[colocacion.actual],
          numero: colocacion.actual + 1, total: colocacion.partes.length, repetida: colocacion.repetida,
        }
      : vista === 'fluidez'
        ? { tipo: 'fluidez', texto: textoFluidez, intento: fluidezKey, referencia: ritmoFluidez }
      : vista === 'propio'
        ? { tipo: 'libre', texto: textoPropioActivo, intento: propioKey }
        : refuerzo
          ? { tipo: 'refuerzo', ejercicio: refuerzo }
          : calentando
            ? { tipo: 'calentamiento', id: leccionId, texto: generarCalentamiento(leccionId, numIntento, layout) }
          : { tipo: 'leccion', id: leccionId, texto: textoIntento, intento: numIntento },
  );
  const ejercicio = $derived(ejercicioDe(seleccion, propias));
  /** Como se llama arriba: numerado si es del temario, y con el nombre por el que se entró. */
  const titulo = $derived(
    vista === 'continua' || vista === 'fluidez' || vista === 'propio' ? nombreModo(vista)
      : vista === 'leccion' && !refuerzo && catalogo.tiene(leccionId)
        ? `${catalogo.indiceEnCurso(leccionId) + 1} · ${ejercicio.titulo}`
        : ejercicio.titulo,
  );
  const toca = $derived(catalogo.queToca(superadas, leccionId));
  const propiaReciente = $derived(propias.find((l) => l.id === leccionId && l.borradaEn === null) ?? null);
  const siguiente = $derived.by(() => {
    const s = enTemario ? catalogo.siguiente(leccionId) : undefined;
    return s && catalogo.estaDesbloqueada(s.id, superadas) ? s : undefined;
  });
  /** La captura está activa solo si hay algo que teclear y nada encima. */
  const practicando = $derived(
    !escenaRota && ((vista === 'leccion' && !presentada) || vista === 'continua' || vista === 'fluidez'
      || (vista === 'propio' && !enEdicionPropio) || (vista === 'colocacion' && colocacion?.fase === 'parte')),
  );
  /** Con la letra grande cada fila cuesta el doble: barra y lección se aprietan. */
  const compacta = $derived(prefs.escala >= 1.4);

  /** Un ejercicio corto con las teclas que más han costado en el intento que acaba. */
  const refuerzoResultado = $derived.by<EjercicioRefuerzo | null>(() => {
    const costaron = intento.resultado?.costaron ?? [];
    return costaron.length > 0
      ? generarRefuerzoDeTeclas(costaron, practicadas, layout, catalogo.cursoDe(leccionId)?.id) : null;
  });
  /** Qué se dice al terminar y qué se ofrece: lo decide `lib/resultado.ts`. */
  const vistaResultado = $derived.by(() => {
    const { resultado } = intento;
    if (!resultado) return null;
    const leccion = catalogo.leccion(leccionId);
    const curso = catalogo.cursoDe(leccionId);
    const modo: DatosResultado['modo'] = vista === 'continua' || vista === 'fluidez' || vista === 'propio' ? vista
      : refuerzo ? 'refuerzo' : enTemario ? 'leccion' : 'propia';
    return decidirResultado({
      modo, resultado, layout,
      texto: ejercicio.texto,
      tono: prefs.tono,
      temario: enTemario && leccion && curso ? {
        leccion,
        siguiente: siguiente ?? null,
        esUltima: catalogo.siguiente(leccionId) === undefined,
        finAlfabeto: curso.finAlfabeto === leccionId,
        idioma: curso.idioma,
        seguidosSinLlegar: seguidosSinLlegar(sesiones, leccionId),
      } : undefined,
      // Solo las que de verdad trae: el espacio, por ejemplo, puede quedarse fuera.
      refuerzo: resultado.costaron.map((t) => t.code)
        .filter((code) => refuerzoResultado?.teclasFlojas.includes(charDeCodigo(code, layout))),
      volverA,
      repaso: enTemario && leccionesOxidadas(sesiones, undefined, leccionId).length > 0,
      // La tanda se valora contra el ritmo de las anteriores, no contra una cifra.
      valoracion: modo === 'fluidez'
        ? valorarTanda(resultado.stats.wpm, resultado.stats.accuracy, ritmoFluidez) : undefined,
      conPuntos: prefs.ayudaTeclado !== 'siempre',
    });
  });

  function trasResultado(destino: Destino): void {
    switch (destino) {
      case 'siguiente': return void (siguiente && elegirLeccion(siguiente.id));
      case 'repetir': return void repetir();
      case 'refuerzo':
        return void (refuerzoResultado && practicarRefuerzo(refuerzoResultado,
          vista === 'continua' || vista === 'fluidez' || vista === 'propio' ? vista : 'leccion'));
      case 'volver': return volver();
      case 'otro':
        if (vista === 'propio') return cambiarTexto();
        return void (vista === 'fluidez' ? nuevaFluidez() : nuevaContinua());
      case 'lecciones':
        // Al volver del panel no puede quedar una lección ya terminada y sin nada que hacer.
        void empezarDeNuevo();
        panel = 'lecciones';
        return;
      case 'inicio': return void irAInicio();
      default: return abrirModo(destino);
    }
  }

  /** Cuándo toca descansar. Se dice en el resultado o en la pausa, nunca al practicar. */
  const descanso = new Descanso();
  const tocaDescanso = $derived(descanso.toca(prefs.recordatorioPausa));
  const descansoALaVista = $derived(
    tocaDescanso && (intento.resultado !== null || (intento.pausado && pregunta === null)),
  );
  onMount(() => descanso.contar(
    () => progresoCargado && practicando && !intento.pausado && !panel && !intento.resultado,
    () => prefs.recordatorioPausa,
  ));
  // Una vez leída y cerrada, la cuenta empieza de nuevo.
  $effect(() => {
    if (!descansoALaVista) return;
    return () => descanso.empezar();
  });

  /**
   * La última tecla pulsada, mientras no se suelte. Solo la mira el resultado, para no
   * hacer caso al espacio o al Intro de quien aún está terminando de teclear.
   */
  let teclaPulsada = $state.raw<string | null>(null);

  onMount(async () => {
    try {
      const abierto = await abrirAlmacen();
      almacen = abierto;
      tipoAlmacen = abierto.tipo;
      errorAlmacen = Boolean(abierto.errorAlmacen);
      const elegido = await perfilDeArranque(abierto);
      // Con varios perfiles y sin nada que decida por la persona, se pregunta.
      if (elegido === null) vista = 'perfil';
      else await entrarConPerfil(elegido);
    } catch (err) {
      console.warn('[libretype] no se pudo preparar el progreso:', err);
    } finally {
      // Pase lo que pase: no poder practicar es peor que perder el histórico.
      progresoCargado = true;
    }
  });

  /**
   * Con qué perfil se abre, o `null` si hay que preguntarlo. La política del
   * equipo manda (crea el perfil si no existe); con uno solo no hay nada que
   * preguntar; y en el respaldo, con SQLite caído, se sigue con el último usado:
   * los perfiles de verdad están en la base de datos que no se ha podido abrir.
   */
  async function perfilDeArranque(a: Almacen): Promise<number | null> {
    if (a.errorAlmacen) return prefs.perfil;
    perfiles = await a.listarPerfiles();
    const { perfilPorDefecto } = await leerPolitica();
    if (perfilPorDefecto) {
      const existente = buscarPerfil(perfiles, perfilPorDefecto);
      if (existente) return existente.id;
      try {
        const creado = await a.crearPerfil(perfilPorDefecto);
        perfiles = await a.listarPerfiles();
        return creado.id;
      } catch (err) {
        console.warn('[libretype] no se pudo crear el perfil de la política:', err);
      }
    }
    return perfiles.length > 1 ? null : (perfiles[0]?.id ?? PERFIL_PRINCIPAL);
  }

  /**
   * Carga lo de ese perfil y lo deja listo para practicar. Sirve al arrancar y al
   * cambiar de perfil: lo que hubiera a medias era de otra persona y no cuenta.
   */
  async function entrarConPerfil(id: number): Promise<void> {
    if (!almacen) return;
    soltarIntento();
    refuerzo = null;
    almacen.usarPerfil(id);
    const datos = await cargarDatos(almacen);
    almacen = datos.almacen;
    tipoAlmacen = datos.almacen.tipo;
    errorAlmacen = Boolean(datos.almacen.errorAlmacen);
    perfilActivo = id;
    sesiones = datos.sesiones;
    propias = datos.propias;
    intento.cargarTeclas(datos.teclas);
    // `ultimaLeccion` es del último perfil que practicó aquí: a otro no le dice nada.
    const guardada = prefs.perfil === id ? prefs.ultimaLeccion : undefined;
    if (prefs.perfil !== id) prefs = { ...prefs, perfil: id };
    fijarLeccion(resolverLeccion(guardada, leccionesSuperadas(sesiones), propias, layout));

    recuerdos = cargarRecuerdos(id);
    textoPropio = recuerdos.textoPropio;
    textoPropioActivo = '';
    errorTextoPropio = '';
    enEdicionPropio = true;

    vista = prefs.tono === null ? 'tono' : primeraVista();
  }

  /**
   * A dónde se llega. Nunca se le suelta un ejercicio a nadie nada más abrir: quien no
   * ha tecleado nunca empieza por dónde van las manos, hasta que la termine o se la
   * salte, y los demás por Inicio, que dice qué toca.
   */
  const primeraVista = (): 'cero' | 'inicio' =>
    sesiones.length === 0 && recuerdos.cero === null ? 'cero' : 'inicio';

  async function cambiarDePerfil(id: number): Promise<void> {
    await entrarConPerfil(id);
    await tick();
    inicio?.enfocar();
  }

  /** Desde «¿Quién practica?»: quien no está en la lista se añade y entra. */
  async function crearYEntrar(alias: string): Promise<void> {
    if (!almacen) return;
    const creado = await almacen.crearPerfil(alias);
    perfiles = await almacen.listarPerfiles();
    await entrarConPerfil(creado.id);
  }

  async function crearPerfil(alias: string): Promise<void> {
    if (!almacen) return;
    await almacen.crearPerfil(alias);
    perfiles = await almacen.listarPerfiles();
  }

  async function renombrarPerfil(id: number, alias: string): Promise<void> {
    if (!almacen) return;
    await almacen.renombrarPerfil(id, alias);
    perfiles = await almacen.listarPerfiles();
  }

  /** Si se borra el que está practicando, se sigue con el principal. */
  async function borrarPerfil(id: number): Promise<void> {
    if (!almacen) return;
    await almacen.borrarPerfil(id);
    olvidarPerfil(id);
    perfiles = await almacen.listarPerfiles();
    if (id === perfilActivo) await cambiarDePerfil(PERFIL_PRINCIPAL);
  }

  onMount(() => {
    let temporizador: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      const entorno = await detectarEntorno();
      if (entorno.tipo === 'gestionado') { gestorDelSistema = entorno.gestor; return; }
      if (entorno.tipo !== 'propio') return; // Navegador: nada que actualizar.
      actualizador = crearActualizador(entorno.api, (e) => { estadoAct = e; });
      if (!prefs.buscarActualizaciones) return;
      // Con retraso a propósito: al arrancar compiten la base de datos, las
      // preferencias y el primer pintado, y esto es lo único que puede esperar.
      temporizador = setTimeout(() => void actualizador?.comprobar(), 4000);
    })();
    return () => { if (temporizador) clearTimeout(temporizador); };
  });

  onMount(() => {
    function onWindowBlur(): void {
      if (practicando && !intento.resultado && !panel && !intento.pausado && intento.stats.typed > 0) {
        pausar();
      }
    }
    window.addEventListener('blur', onWindowBlur);
    return () => window.removeEventListener('blur', onWindowBlur);
  });

  // Ctrl+ / Ctrl− / Ctrl+0 mueven --ui-scale y no el zoom del motor (ver lib/tamano.ts).
  onMount(() => escucharAtajosTamano(
    window,
    () => prefs.escala,
    (escala) => { prefs = { ...prefs, escala }; },
  ));

  function elegirTono(tono: Tono): void {
    prefs = { ...prefs, tono };
    vista = primeraVista();
  }

  function anotarTecla(code: string, acierto: boolean, ms: number, caracter: string, paso: number): void {
    if (prefs.sonido) {
      if (acierto) sonido.acierto(prefs.volumen);
      else sonido.fallo(prefs.volumen);
    }
    intento.anotar(code, acierto, ms, cuentaParaDominio(ejercicio.idSesion), caracter, paso);
  }

  async function terminada(stats: Stats): Promise<void> {
    // El calentamiento no se guarda, no enseña resultado y no cuenta para nada.
    if (calentando) return irAEtapa('conocidas');

    const sesion = sesionDe(ejercicio.idSesion, stats);

    // Una parte de la prueba no abre el diálogo de resultado: se guarda repartida entre
    // sus lecciones y se pasa a la siguiente, o se ofrece repetirla, o se acaba.
    if (vista === 'colocacion' && colocacion) {
      const { estado, sesiones: nuevas } = trasParte(colocacion, sesion, superadas);
      sesiones = [...sesiones, ...nuevas];
      colocacion = estado;
      const guardado = nuevas.length > 0
        ? intento.guardar(almacen, ...nuevas).then(() => intento.errorGuardado) : null;
      intento.descartar();
      await tick();
      // Las tarjetas se llevan el foco solas.
      if (estado.fase === 'parte') drill?.enfocar();
      if (await guardado) errorColocacion = true;
      return;
    }

    // Todo esto se calcula antes de guardar: después, la propia sesión ya sería la
    // marca, y las teclas recién dominadas ya no serían nuevas.
    const previo = porLeccion.get(sesion.leccion);
    const record = esRecord(previo, sesion);
    const superadaAntes = superadas.has(sesion.leccion);
    const mejora = previo !== undefined && sesion.pctAcierto > previo.mejorPct;
    const balance = intento.balance(layout, enTemario ? catalogo.leccion(leccionId)?.nuevas : '');
    sesiones = [...sesiones, sesion];
    intento.resultado = { ...balance, stats, record, superadaAntes, mejora };
    intento.logroDicho(vistaResultado?.secundario?.tipo === 'logro');
    if (prefs.sonido) sonido.fin(prefs.volumen);
    await intento.guardar(almacen, sesion);
  }

  async function exportarProgreso(): Promise<string> {
    if (!almacen) return "";
    return await almacen.exportar();
  }

  /**
   * El panel se queda abierto: es donde se dice cómo ha ido, y una operación que
   * sustituye todo el progreso no puede terminar sin ningún aviso. Lo de debajo se
   * pone al día sin llevarse el foco, que sigue en el panel.
   */
  async function importarProgreso(json: string, modo: ModoImportacion = 'sustituir'): Promise<ResultadoRestauracion | void> {
    if (!almacen) return;
    importando = true;
    try {
      let resultado: ResultadoRestauracion;
      try {
        resultado = await almacen.importar(json, modo);
      } catch (err) {
        // Las lecciones pueden haber quedado a medias: que se vea lo que hay en disco.
        await releerDelAlmacen();
        throw err;
      }
      await releerDelAlmacen();
      descartarIntento();
      refuerzo = null;
      fijarLeccion(resolverLeccion(leccionId, superadas, propias, layout));
      vista = 'inicio';
      return resultado;
    } finally {
      // Hasta aquí, no antes: mientras se relee, «Cerrar» enseñaría datos a medias.
      importando = false;
    }
  }

  async function releerDelAlmacen(): Promise<void> {
    if (!almacen) return;
    try {
      sesiones = await almacen.leerTodas();
      propias = await almacen.leerLecciones();
      intento.cargarTeclas(await almacen.leerTeclas());
    } catch (err) {
      console.warn('[libretype] no se pudo releer el progreso:', err);
    }
  }

  /** Desde Inicio, a las copias de «Este equipo» con el foco en el botón que las trae. */
  async function traerCopia(): Promise<void> {
    seccionAjustes = 'equipo';
    panel = 'ajustes';
    await tick();
    seccionAjustes = 'ver';
    document.querySelector<HTMLElement>('.copias .importar')?.focus();
  }

  /** Desde Progreso, a lo que toca; con el curso acabado, a repasar. */
  function seguirPracticando(): void {
    if (toca) void elegirLeccion(toca.id);
    else void activarContinua();
  }

  /**
   * Rechaza si no se ha podido, para que el panel lo diga. Si va bien, el panel sigue
   * abierto, que es donde se cuenta, con el foco en su título: el botón se ha ido.
   */
  async function borrarProgreso(): Promise<void> {
    try {
      await almacen?.borrarTodo();
    } catch (err) {
      // Puede haberse borrado una parte: que se vea lo que hay en disco.
      await releerDelAlmacen();
      throw err;
    }
    sesiones = [];
    propias = await almacen?.leerLecciones() ?? [];
    intento.cargarTeclas(new Map());
    recuerdos = olvidarPractica(perfilActivo);
    textoPropio = '';
    textoPropioActivo = '';
    enEdicionPropio = true;
    descartarIntento();
    refuerzo = null;
    fijarLeccion(catalogo.primera.id);
    vista = 'inicio';
    await tick();
    dialogo?.enfocarTitulo();
  }

  /** El último texto propio se recuerda según se escribe: cerrar no puede perderlo. */
  $effect(() => {
    const texto = textoPropio;
    untrack(() => {
      if (progresoCargado && texto !== recuerdos.textoPropio) recuerdos = recordar(perfilActivo, { textoPropio: texto });
    });
  });

  // Aplicar y guardar van juntos: un ajuste que no sobrevive a cerrar la app
  // deja fuera a quien depende de él.
  $effect(() => {
    aplicar(prefs, document.documentElement);
    guardarPrefs(prefs);
  });

  function fijarLeccion(id: string): void {
    leccionId = id;
    if (prefs.ultimaLeccion !== id) prefs = { ...prefs, ultimaLeccion: id };
    etapaLeccion = catalogo.leccion(id)?.nuevas && !porLeccion.has(id) ? 'presentacion' : 'texto';
    prepararTextoIntento();
  }

  /**
   * Decide el texto del intento que empieza. La primera vez, el revisado a mano;
   * si la lección ya se ha practicado, uno nuevo, para que el objetivo mida
   * destreza y no memoria. Se llama al entrar en una lección y al repetirla, no
   * al reiniciar a medias: ese sigue siendo el mismo intento.
   */
  function prepararTextoIntento(): void {
    const yaPracticada = porLeccion.has(leccionId);
    const texto = catalogo.tiene(leccionId)
      ? textoDeIntento(
        leccionId, yaPracticada, semillaNueva(),
        palabrasPorTexto(prefs.longitudTexto) / PALABRAS_POR_LONGITUD.normal,
      )
      : null;
    textoIntento = texto !== null && texto !== catalogo.leccion(leccionId)?.text ? texto : null;
    numIntento++;
  }

  /** Lo que había a medias deja de contar, y con ello se va el resultado que lo enseñaba. */
  function descartarIntento(): void {
    cerrarResultado();
    intento.descartar();
    pregunta = null;
  }

  /**
   * Abandona lo que hubiera a medias y cierra lo que hubiera encima. Cerrar antes de
   * sustituir la lección: WebKit restaura el foco del diálogo y, si el campo anterior
   * ya no existe, lo manda al documento.
   */
  function soltarIntento(): void {
    descartarIntento();
    dialogo?.cerrar();
    panel = null;
    borradorPanel = null;
  }

  /** De la presentación al calentamiento o al texto. Lo tecleado en otra etapa no cuenta. */
  async function irAEtapa(etapa: typeof etapaLeccion): Promise<void> {
    descartarIntento();
    etapaLeccion = etapa;
    await tick();
    drill?.enfocar();
  }

  /**
   * «Ver las teclas» desde la práctica. El texto a medias no se tira: se queda montado
   * debajo, y al volver sigue por donde iba.
   */
  function verTeclas(): void {
    pregunta = null;
    intento.pausado = false;
    etapaLeccion = 'presentacion';
  }

  /** De vuelta al texto; si se estaba a medias, sin perder nada. */
  async function volverAlTexto(): Promise<void> {
    if (intento.stats.typed === 0) return irAEtapa('texto');
    etapaLeccion = 'texto';
    await tick();
    drill?.enfocar();
  }

  /** Si la lección es la misma hace falta reiniciarla; si cambia, se monta de cero. */
  async function arrancarDrill(): Promise<void> {
    drill?.restart();
    await tick();
    drill?.enfocar();
  }

  async function elegirLeccion(id: string): Promise<void> {
    const abrible = catalogo.tiene(id)
      ? catalogo.estaDesbloqueada(id, superadas)
      : esIdPropio(id) && resolverLeccion(id, superadas, propias, layout) === id;
    if (!progresoCargado || !abrible) return;
    soltarIntento();
    refuerzo = null;
    fijarLeccion(id);
    vista = 'leccion';
    await arrancarDrill();
  }

  /** A Inicio desde donde sea. Lo que hubiera a medias se pierde: preguntar es de `salir()`. */
  async function irAInicio(): Promise<void> {
    soltarIntento();
    // Un refuerzo abandonado no se puede retomar.
    refuerzo = null;
    escenaRota = false;
    vista = 'inicio';
    await tick();
    inicio?.enfocar();
  }

  /** Por debajo de esto, repetirlo cuesta menos que contestar a una pregunta. */
  const MUCHO_ESCRITO = 20;

  /**
   * El botón «Inicio» de la barra y el de la tarjeta de pausa piden salir; con mucho
   * escrito, solo sale contestar a la pregunta (`confirmar`). Volver a pulsar el que
   * preguntó no puede contar como un sí: un doble clic tiraba lo escrito.
   */
  function salir(): void {
    if (pregunta === 'salir') return;
    // Mirando las teclas con el texto a medias también hay algo que perder: se pregunta
    // sobre el texto, que es de lo que se habla.
    if (presentada && intento.stats.typed > MUCHO_ESCRITO) etapaLeccion = 'texto';
    if (practicando && intento.stats.typed > MUCHO_ESCRITO) {
      pausar('salir');
      return;
    }
    // Irse de la lección cero a propósito es saltársela: no se vuelve a ella sola,
    // pero al abrirla otra vez sigue por el mismo paso.
    if (vista === 'cero' && recuerdos.cero === null) recuerdos = recordar(perfilActivo, { cero: 'saltada' });
    void irAInicio();
  }

  /** Que sí a lo que pregunta la tarjeta de pausa: lo escrito se pierde aquí y solo aquí. */
  function confirmar(): void {
    if (pregunta === 'salir') void irAInicio();
    else if (pregunta === 'reiniciar') void empezarDeNuevo();
    else if (pregunta === 'texto') alCambiarDeTexto();
  }

  function abrirCero(): void {
    soltarIntento();
    refuerzo = null;
    vista = 'cero';
  }

  function terminarCero(): void {
    recuerdos = recordar(perfilActivo, { cero: 'hecha', paso: 0 });
    // Quien ya practica ha venido a repasar: vuelve a lo suyo, sin perder el sitio. Si la
    // última que abrió ya la tiene superada, lo suyo es lo que toca, como dice Inicio.
    void elegirLeccion(
      sesiones.length > 0 && toca && superadas.has(leccionId) ? toca.id
        : sesiones.length > 0 ? resolverLeccion(leccionId, superadas, propias, layout) : catalogo.primera.id,
    );
  }

  function abrirModo(modo: Modo): void {
    if (modo === 'continua') void activarContinua();
    else if (modo === 'fluidez') void nuevaFluidez();
    else if (modo === 'propio') void activarPropio();
    else void abrirLecciones();
  }

  async function abrirLecciones(borrador: Partial<Borrador> | null = null): Promise<void> {
    const sustituye = panel !== null;
    borradorPanel = borrador;
    panel = 'lecciones';
    if (!sustituye || borrador) return;
    // El diálogo sigue abierto y solo cambia lo de dentro: el botón pulsado se ha ido
    // y con él el foco, que caería al documento. El título, además, dice dónde se está.
    await tick();
    dialogo?.enfocarTitulo();
  }

  async function activarContinua(): Promise<void> {
    soltarIntento();
    refuerzo = null;
    nivelPractica = ultimaConocida(practicadas, superadas, catalogo.cursoDe(leccionId)?.id);
    textoContinua = catalogo.textoPractica(nivelPractica, palabrasPorTexto(prefs.longitudTexto));
    continuaKey++;
    vista = 'continua';
    await arrancarDrill();
  }

  async function nuevaContinua(): Promise<void> {
    soltarIntento();
    textoContinua = catalogo.textoPractica(nivelPractica, palabrasPorTexto(prefs.longitudTexto));
    continuaKey++;
    await arrancarDrill();
  }

  /** Enseña la tarjeta de la prueba; las partes empiezan al pulsar su botón. */
  function abrirColocacion(): void {
    const prueba = prepararColocacion(superadas, catalogo.cursoDe(leccionId)?.id);
    if (!progresoCargado || prueba === null) return;
    soltarIntento();
    refuerzo = null;
    errorColocacion = false;
    colocacion = prueba;
    vista = 'colocacion';
  }

  /** Empieza la prueba o, si una parte ha costado, la repite. */
  async function empezarColocacion(): Promise<void> {
    if (!colocacion) return;
    colocacion = { ...colocacion, fase: 'parte', repetida: colocacion.fase === 'otra' };
    await tick();
    drill?.enfocar();
  }

  /** Por dónde seguir tras la prueba: la primera lección nueva, o `null` si no queda ninguna. */
  const trasColocacion = $derived.by(() => {
    const destino = catalogo.ultimaDisponible(superadas, catalogo.cursoDe(leccionId)?.id);
    return superadas.has(destino.id) ? null : destino;
  });

  /** Empieza o repite una tanda de fluidez con lo que ya se conoce del curso que se sigue. */
  async function nuevaFluidez(): Promise<void> {
    soltarIntento();
    refuerzo = null;
    const hasta = ultimaConocida(practicadas, superadas, catalogo.cursoDe(leccionId)?.id);
    textoFluidez = generarTanda(hasta, palabrasPorTexto(prefs.longitudTexto));
    // Antes de esta tanda: después, ella misma ya contaría en su propia meta.
    ritmoFluidez = ritmoReferencia(sesiones);
    fluidezKey++;
    vista = 'fluidez';
    await arrancarDrill();
  }

  function elegirNivelPractica(id: string): void {
    nivelPractica = id;
    void nuevaContinua();
  }

  /** Cambiar de texto tira lo escrito, así que con mucho se pregunta, como al reiniciar. */
  function pedirOtroTexto(cambiar: () => void): void {
    alCambiarDeTexto = cambiar;
    if (intento.stats.typed > MUCHO_ESCRITO) pausar('texto');
    else cambiar();
  }

  async function activarPropio(): Promise<void> {
    soltarIntento();
    refuerzo = null;
    vista = 'propio';
    if (textoPropioActivo && !enEdicionPropio) await arrancarDrill();
    else enEdicionPropio = true;
  }

  async function empezarTextoPropio(): Promise<void> {
    errorTextoPropio = '';
    if (!textoPropio.trim()) {
      errorTextoPropio = 'Todavía no hay nada que practicar. Escribe o pega un texto arriba.';
      return;
    }
    const limpio = normalizarTextoLibre(textoPropio, caracteresEscribibles(layout));
    if (!limpio) {
      errorTextoPropio = 'Este texto no tiene ningún carácter que se pueda teclear con tu teclado. Prueba con otro.';
      return;
    }
    // Cada letra es un nodo del DOM: un libro pegado entero deja la práctica sin respuesta.
    const caracteres = [...limpio].length;
    if (caracteres > LIMITES.textoMax) {
      errorTextoPropio = `Este texto tiene ${caracteres} caracteres y caben ${LIMITES.textoMax}. Prueba con un trozo.`;
      return;
    }
    textoPropioActivo = limpio;
    enEdicionPropio = false;
    propioKey++;
    intento.descartar();
    await arrancarDrill();
  }

  /** El resultado cierra su diálogo al desmontarse; esto lo hace antes, ver `soltarIntento`. */
  function cerrarResultado(): void {
    document.querySelector<HTMLDialogElement>('#dialogo-resultado')?.close();
  }

  /** El texto anterior se abandona: lo que tuviera a medias, en pausa o no, se va con él. */
  function cambiarTexto(): void {
    descartarIntento();
    enEdicionPropio = true;
  }

  /** El mismo intento desde el principio, con el mismo texto. Pregunta si hay mucho escrito. */
  function reiniciar(): void {
    if (intento.stats.typed > MUCHO_ESCRITO) pausar('reiniciar');
    else void empezarDeNuevo();
  }

  async function empezarDeNuevo(): Promise<void> {
    descartarIntento();
    await arrancarDrill();
  }

  /** Repetir tras terminar es otro intento: en el temario toca texto nuevo. */
  async function repetir(): Promise<void> {
    const otroTexto = intento.resultado !== null && enTemario;
    descartarIntento();
    if (otroTexto) prepararTextoIntento();
    await arrancarDrill();
  }

  /**
   * Para el intento y abre su tarjeta, que es quien se lleva el foco: el campo se
   * desactiva y, sin eso, el teclado se quedaría en el documento.
   */
  function pausar(motivo: Pregunta = null): void {
    pregunta = motivo;
    intento.pausado = true;
  }

  async function seguir(): Promise<void> {
    pregunta = null;
    intento.pausado = false;
    await tick();
    drill?.enfocar();
  }

  /** Acabado el refuerzo, a donde se estaba: lo que diga el botón (`resultado.ts`). */
  function volver(): void {
    switch (volverA) {
      case 'leccion': return void elegirLeccion(leccionId);
      case 'toca': return seguirPracticando();
      case 'continua':
        // Sin `activarContinua`: el nivel que se había elegido se conserva.
        refuerzo = null;
        vista = 'continua';
        return void nuevaContinua();
      default: return abrirModo(volverA);
    }
  }

  async function practicarRefuerzo(ej: EjercicioRefuerzo, desde: VolverA): Promise<void> {
    soltarIntento();
    // Desde Progreso no se ha elegido nivel: el del repaso sería el primero del curso.
    if (desde === 'continua' && vista !== 'continua') {
      nivelPractica = ultimaConocida(practicadas, superadas, catalogo.cursoDe(leccionId)?.id);
    }
    volverA = desde;
    refuerzo = ej;
    vista = 'leccion';
    await arrancarDrill();
  }

  /**
   * Una personalizada ha cambiado. Si es la que está abierta, el `{#key}` vuelve a
   * montar la práctica con el texto nuevo, y el intento a medias ya no vale.
   */
  function alCambiarPropias(lista: LeccionPropia[]): void {
    const antes = ejercicio.clave;
    propias = lista;
    if (ejercicioDe(seleccion, lista).clave !== antes) intento.descartar();
  }

  /** Si se borra la que estaba abierta, se vuelve a un sitio seguro sin cerrar el panel. */
  function alBorrarPropia(id: string): void {
    if (leccionId !== id) return;
    fijarLeccion(resolverLeccion(undefined, superadas, propias, layout));
    if (vista === 'leccion' && !refuerzo) intento.descartar();
  }

  function cambiarAjustes(cambios: Partial<Preferencias>): void {
    if (cambios.layout) layout = obtenerLayout(cambios.layout);
    prefs = { ...prefs, ...cambios };
  }

  /** Lo que se esté escribiendo en «Tus lecciones» no se pierde por un Escape. */
  const sePuedeCerrar = (): boolean => !panelLecciones || panelLecciones.intentarCerrar();

  async function cerrarPanel(): Promise<void> {
    // El resultado de restaurar una copia se dice en este panel: no puede irse antes.
    if (importando) return;
    dialogo?.cerrar();
    panel = null;
    borradorPanel = null;
    await tick();
    // Los Ajustes se abren desde la tarjeta de pausa: ahí se vuelve, y no al texto.
    if (practicando && intento.pausado) document.querySelector<HTMLElement>('.pausa-cartel .primario')?.focus();
    else if (practicando) drill?.enfocar();
    // Quien abrió el panel puede haberse ido con lo que cambió dentro.
    else if (vista === 'inicio' && (!document.activeElement || document.activeElement === document.body)) inicio?.enfocar();
  }

  /**
   * La primera vez que se abre no se ha pulsado nada, y el foco se quedaba en el
   * documento: un lector de pantalla no decía dónde se estaba. Va al título, no a una
   * opción, para que se lea qué es esto antes de elegir.
   */
  function enfocarTitulo(pantalla: HTMLElement): void {
    const titulo = pantalla.querySelector('h2');
    if (!titulo) return;
    titulo.tabIndex = -1;
    titulo.focus({ preventScroll: true });
  }

  const CONTROL = 'button, a, select, input, textarea, summary, dialog';
  const dentroDe = (e: MouseEvent, selector: string): Element | null =>
    (e.target instanceof Element ? e.target.closest(selector) : null);

  /**
   * El ratón no puede dejar la práctica sin foco: pulsar el teclado dibujado, la pista o
   * el fondo lo mandaba al documento, y se seguía tecleando sin que entrara nada. Solo lo
   * devuelve el ratón; quien sale con Tab ha salido a propósito.
   *
   * El segundo clic de un doble clic no mueve el foco si cae en otra cosa que el primero:
   * la pantalla ya ha cambiado debajo, y ese sitio no lo ha elegido nadie.
   */
  function alBajarRaton(e: MouseEvent): void {
    const control = dentroDe(e, CONTROL);
    if (e.detail <= 1) primerControl = control;
    // Ni si es el mismo pero la pantalla ya se ha llevado el foco a una pregunta.
    else if (control !== primerControl
      || (control instanceof HTMLButtonElement && control !== document.activeElement)) e.preventDefault();
    if (control || !practicando || intento.pausado || panel || intento.resultado) return;
    e.preventDefault();
    drill?.enfocar();
  }

  /**
   * Y tampoco pulsa: un doble clic en un nombre de «¿Quién practica?» entraba y además
   * abría la lección. Repetir deprisa sobre el mismo botón sí cuenta. Solo botones y
   * enlaces: el clic que una etiqueta le pasa a su casilla también llega como segundo.
   */
  function alClicar(e: MouseEvent): void {
    const boton = dentroDe(e, 'button, a, summary');
    if (e.detail <= 1 || !boton || boton === primerControl) return;
    e.preventDefault();
    e.stopPropagation();
  }

  function alFallarEscena(err: unknown): void {
    console.error('[libretype] no se pudo pintar la escena:', err);
    escenaRota = true;
  }

  async function copiaDeEmergencia(): Promise<string | null> {
    const json = await exportarProgreso();
    if (!json) throw new Error('No hay almacén del que copiar.');
    return (await guardarFichero(`libretype-progreso-${new Date().toISOString().slice(0, 10)}.json`, json)).ruta;
  }
</script>

<svelte:window
  onkeydown={(e) => { if (!e.repeat) teclaPulsada = e.code || null; }}
  onkeyup={(e) => { if (e.code === teclaPulsada) teclaPulsada = null; }}
  onblur={() => (teclaPulsada = null)}
  onmousedowncapture={alBajarRaton}
  onclickcapture={alClicar}
/>

<!--
  Todo cabe en la ventana sin scroll, y no es una preferencia estética: el
  alumno necesita ver a la vez el texto, la pista y el teclado. Si hay que
  desplazarse, se rompe justo la relación que enseña a no mirarse las manos.

  De ahí la estructura: barra compacta arriba, y el teclado ocupando lo que
  sobre. Los ajustes y el progreso son paneles superpuestos, no bloques que
  empujen el contenido hacia abajo.
-->
<div class="app" class:compacta>
  <BarraSuperior
    modo={!progresoCargado || vista === 'tono' || vista === 'perfil' ? 'entrada'
      : practicando ? 'practica' : vista === 'inicio' && !escenaRota ? 'inicio' : 'aparte'}
    {titulo}
    pausado={intento.pausado}
    stats={prefs.ocultarMetricas || vista === 'colocacion' || calentando ? null : intento.stats}
    aviso={avisoActualizacion}
    {panel}
    hayProgreso={sesiones.length > 0}
    onInicio={salir}
    onPausar={() => pausar()}
    onPanel={(cual) => (panel = panel === cual ? null : cual)}
    onDescargar={() => void actualizador?.descargar()}
    onReiniciarApp={() => void actualizador?.reiniciar()}
  />

  {#snippet tarjetaPausa()}
    <TarjetaPausa
      {pregunta}
      descanso={tocaDescanso}
      onSeguir={() => void seguir()}
      onReiniciar={reiniciar}
      onSalir={salir}
      onConfirmar={confirmar}
      onAjustes={() => (panel = 'ajustes')}
    />
  {/snippet}

  <main class="escena">
    <svelte:boundary onerror={alFallarEscena}>
      {#if !progresoCargado}
        <p class="note" role="status">Cargando progreso…</p>
      {:else if vista === 'perfil'}
        <!-- También aquí el tamaño: es la primera pantalla de un equipo compartido. -->
        <div class="centrado primera">
          <TamanoTexto id="tamano-perfil" compacto escala={prefs.escala}
                       onCambiar={(escala) => (prefs = { ...prefs, escala })} />
          <QuienPractica {perfiles} onElegir={(id) => void entrarConPerfil(id)} onCrear={crearYEntrar} />
        </div>
      {:else if vista === 'inicio'}
        <Inicio
          bind:this={inicio}
          {toca}
          cursoId={catalogo.cursoDe(leccionId)?.id}
          {superadas}
          haySesiones={sesiones.length > 0}
          {errorAlmacen}
          {layout}
          alias={perfiles.length > 1 ? aliasActivo : ''}
          propia={propiaReciente}
          ceroEnPaso={recuerdos.cero !== 'hecha' && recuerdos.paso > 0 ? recuerdos.paso + 1 : null}
          onLeccion={(id) => void elegirLeccion(id)}
          onModo={abrirModo}
          onCero={abrirCero}
          onColocacion={abrirColocacion}
          onCambiarPersona={() => (vista = 'perfil')}
          onTraerCopia={() => void traerCopia()}
        />
      {:else if vista === 'tono'}
        <div class="centrado bienvenida" {@attach enfocarTitulo}>
          <SelectorTono onElegir={elegirTono} escala={prefs.escala}
                        onEscala={(escala) => (prefs = { ...prefs, escala })} />
        </div>
      {:else if vista === 'cero'}
        <LeccionCero
          {layout}
          textoTerminar={sesiones.length > 0 ? 'Volver a tu lección' : undefined}
          pasoInicial={recuerdos.cero === 'hecha' ? 0 : recuerdos.paso}
          onPaso={(paso) => { if (recuerdos.cero !== 'hecha') recuerdos = recordar(perfilActivo, { paso }); }}
          onTerminar={terminarCero}
        />
      {:else if vista === 'colocacion' && colocacion && colocacion.fase !== 'parte'}
        <PruebaColocacion
          fase={colocacion.fase}
          partes={colocacion.partes.map((p) => p.titulo)}
          actual={colocacion.actual}
          avanza={colocacion.avanza}
          seguirEn={trasColocacion?.title ?? null}
          errorGuardado={errorColocacion}
          onEmpezar={() => void empezarColocacion()}
          onSeguir={() => trasColocacion && void elegirLeccion(trasColocacion.id)}
          onModo={abrirModo}
        />
      {:else if vista === 'propio' && enEdicionPropio}
        <EditorTextoPropio
          bind:texto={textoPropio}
          error={errorTextoPropio}
          onEmpezar={empezarTextoPropio}
          onGuardarComoLeccion={() => abrirLecciones({ texto: textoPropio })}
        />
      {:else}
        {#if vista === 'continua'}
          <div class="barra-practica">
            <label for="selector-nivel-practica">Hasta la lección:</label>
            <SelectConfirmado
              id="selector-nivel-practica"
              valor={nivelPractica}
              pista="Pulsa Intro para usarlo · Esc para volver"
              onElegir={(id) => pedirOtroTexto(() => elegirNivelPractica(id))}
            >
              {#each catalogo.lecciones.filter((l) => catalogo.estaDesbloqueada(l.id, superadas)) as l (l.id)}
                <option value={l.id}>{catalogo.indiceEnCurso(l.id) + 1}. {l.title}</option>
              {/each}
            </SelectConfirmado>
            <button onclick={() => pedirOtroTexto(() => void nuevaContinua())}>Nuevo texto</button>
          </div>
        {:else if vista === 'propio'}
          <div class="barra-practica">
            <span class="chip neutro">Practicando tu propio texto ({textoPropioActivo.length} caracteres)</span>
            <button onclick={() => pedirOtroTexto(cambiarTexto)}>Cambiar texto</button>
          </div>
        {/if}
        {#if presentada}
          {#key presentada.id + etapaLeccion}
            <Presentacion
              leccion={presentada}
              {layout}
              momento={etapaLeccion === 'conocidas' ? 'conocidas' : intento.stats.typed > 0 ? 'consulta' : 'nueva'}
              onProbar={() => void irAEtapa('calentamiento')}
              onTexto={() => void volverAlTexto()}
            />
          {/key}
        {/if}
        <!-- Mirar las teclas a mitad de un texto no lo desmonta, solo lo aparta. -->
        {#if !presentada || intento.stats.typed > 0}
        <div class="practica" class:apartada={presentada}>
        {#key ejercicio.clave}
          <Drill
            bind:this={drill}
            {layout}
            activo={!panel && !intento.resultado && !presentada}
            pausado={intento.pausado}
            {tarjetaPausa}
            onPausar={() => pausar()}
            ignorarRepeticion={prefs.ignorarRepeticion}
            target={ejercicio.texto}
            {titulo}
            explicacion={ejercicio.explicacion}
            accion={accionDrill}
            espacioJusto={prefs.escala >= 1.4}
            movimiento={prefs.movimiento}
            animaciones={prefs.movimiento === 'reducido' ? 'reducidas' : 'normales'}
            {dominios}
            onDone={terminada}
            onTecla={anotarTecla}
            onStats={(s) => (intento.stats = s)}
          />
        {/key}
        </div>
        {/if}
      {/if}

      {#snippet failed(_error, reset)}
        <EscenaRota onInicio={async () => { await irAInicio(); reset(); }} onGuardarCopia={copiaDeEmergencia} />
      {/snippet}
    </svelte:boundary>
  </main>

  {#if intento.resultado && vistaResultado}
    <ResultadoLeccion
      vista={vistaResultado}
      stats={intento.resultado.stats}
      celebra={prefs.tono === 'juego'}
      errorGuardado={intento.errorGuardado}
      descanso={tocaDescanso}
      {teclaPulsada}
      onAccion={trasResultado}
    />
  {/if}

  {#if panel}
    <!-- Con más de un perfil, el título dice de quién es lo que se enseña. -->
    <PanelSuperpuesto
      bind:this={dialogo}
      ancho={panel === 'progreso' ? 'normal' : panel}
      etiqueta={panel === 'ajustes' ? 'Ajustes' : panel === 'lecciones' ? 'Tus lecciones' : 'Progreso'}
      titulo={(panel === 'ajustes' ? 'Ajustes' : panel === 'lecciones' ? 'Tus lecciones' : voz.progreso)
        + (panel !== 'ajustes' && perfiles.length > 1 && aliasActivo ? ` · ${aliasActivo}` : '')}
      bloqueado={importando}
      {sePuedeCerrar}
      onCerrar={() => void cerrarPanel()}
    >
      {#if panel === 'lecciones'}
        <LeccionesPropias
          bind:this={panelLecciones}
          {almacen}
          lecciones={propias}
          {layout}
          {porLeccion}
          borradorInicial={borradorPanel}
          onCambio={alCambiarPropias}
          onBorrada={alBorrarPropia}
          onPracticar={elegirLeccion}
          onCerrar={cerrarPanel}
        />
      {:else if panel === 'ajustes'}
        <PanelAjustes
          {prefs}
          onCambiar={cambiarAjustes}
          layoutId={layout.id}
          {aprendidas}
          {gestorDelSistema}
          {actualizador}
          {estadoAct}
          onProbarSonido={(cual, volumen) => sonido[cual](volumen)}
          seccionInicial={seccionAjustes}
        >
          {#snippet equipo()}
            <DatosYPersonas
              {sesiones}
              teclas={intento.teclas}
              {perfiles}
              activo={perfilActivo}
              {tipoAlmacen}
              {errorAlmacen}
              onCambiarPerfil={(id) => void cambiarDePerfil(id)}
              onCrearPerfil={crearPerfil}
              onRenombrarPerfil={renombrarPerfil}
              onBorrarPerfil={borrarPerfil}
              onExportar={exportarProgreso}
              onImportar={importarProgreso}
              onBorrar={borrarProgreso}
            />
          {/snippet}
        </PanelAjustes>
      {:else}
        <Progreso
          {sesiones}
          lecciones={catalogo.lecciones}
          leccionesPropias={propias}
          {errorAlmacen}
          recuperadas={almacen?.recuperadas}
          teclas={intento.teclas}
          cursoActual={catalogo.cursoDe(leccionId)?.id}
          {layout}
          onPracticarRefuerzo={(ej) => practicarRefuerzo(ej, toca ? 'toca' : 'continua')}
          onGestionarLecciones={() => abrirLecciones()}
          onIrAPracticar={seguirPracticando}
          leccionActual={vista === 'leccion' && !refuerzo ? leccionId : null}
          celebra={prefs.tono === 'juego'}
        />
      {/if}
    </PanelSuperpuesto>
  {/if}
</div>

<style>
  /* Altura fija de ventana: nada de scroll de página. Lo que no cabe se
     encoge (el teclado) o se desplaza dentro de su propia caja (el texto).

     `clip` y no solo `hidden`: una caja con `hidden` no se desplaza con la rueda
     pero sí por programa, y enfocar un campo fuera de vista la movía. Los campos de
     captura cuelgan de aquí, así que al enfocarlos con la letra al 200% se iba la
     barra, y en la lección cero la pantalla se quedaba en blanco y sin salida.
     `hidden` queda de respaldo para los motores que no conocen `clip`. */
  .app {
    height: 100dvh;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    overflow: hidden;
    overflow: clip;
    position: relative;
  }

  /* Un botón desactivado no avisa del clic, y el foco se iba al documento: el segundo clic
     de un doble clic en «Pausar» lo sacaba de la tarjeta de pausa. */
  .app :global(.barra button:disabled) { pointer-events: none; }

  .escena {
    min-height: 0;
    display: grid;
    /* El teclado mide su suelo contra este ancho, ver `.drill` en Drill.svelte. */
    container-type: inline-size;
    /* La barra de práctica ocupa lo justo: si no, se reparte el sobrante a medias
       con la lección y se lo quita al teclado. */
    grid-template-rows: minmax(0, 1fr);
    padding: var(--space-3) var(--space-4);
    /* Último recurso. Con la letra al 200% en una ventana baja puede no caber
       todo por mucho que se encojan las piezas; entonces esta zona se desplaza.
       Desplazarse es malo; recortar contenido y que nadie lo encuentre es peor. */
    overflow-y: auto;
  }
  /* Cambiar de pantalla es un fundido corto. Solo opacidad: nada se mueve de sitio
     mientras se empieza a leer. Con movimiento reducido dura 0. */
  .escena > :global(*), .practica > :global(*) { animation: aparecer var(--motion-base) var(--ease); }
  @keyframes aparecer { from { opacity: 0; } }
  .compacta .escena { padding: var(--space-1) var(--space-2); }
  .escena:has(> .barra-practica) { grid-template-rows: auto minmax(0, 1fr); }
  /* `safe`: si no cabe, centrar dejaría la parte de arriba donde no se puede llegar. */
  .centrado { align-self: safe center; justify-self: center; max-width: 72ch; }
  .centrado.bienvenida { max-width: none; }
  /* El foco pasa por el título para que se lea, pero no es un control. */
  .centrado.bienvenida :global(h2:focus) { outline: none; }
  .primera { display: grid; gap: var(--space-6); }
  .compacta .primera { gap: var(--space-3); }

  /* No es una caja: la práctica sigue siendo hija de la escena para la rejilla. */
  .practica { display: contents; }
  .practica.apartada { display: none; }

  .note { margin: 0; font-size: var(--text-sm); color: var(--fg-muted); }

  @media (max-height: 620px) {
    .escena { padding: var(--space-2) var(--space-3); }
  }

  .barra-practica {
    /* Los mismos bordes que la práctica de debajo. */
    width: min(100%, var(--ancho-practica));
    justify-self: center;
    display: flex;
    align-items: center;
    gap: var(--space-2) var(--space-3);
    margin-bottom: var(--space-2);
    font-size: var(--text-sm);
    color: var(--fg-muted);
    flex-wrap: wrap;
  }
  .compacta .barra-practica { flex-wrap: nowrap; margin-bottom: calc(var(--space-1) / 2); }
  .compacta .barra-practica > :global(.confirmado) { flex: 1 1 0; }
  .compacta .barra-practica :global(select) { padding-block: 0; }
  .compacta .barra-practica label, .compacta .barra-practica > span {
    position: absolute; width: 1px; height: 1px;
    overflow: hidden; clip-path: inset(50%);
  }
  .compacta .barra-practica button { padding: 0 var(--space-3); white-space: nowrap; }
</style>
