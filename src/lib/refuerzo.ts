import { claveDe, enumerar, esTecla, MAYUSCULAS, nombreClave, nombreTecla } from './fallos';
import { dominioDe, DOMINADA, INTENTOS_MINIMOS, PRECISION_MINIMA, type EstadoTecla } from './keyboard/dominio';
import { buildIndex, ES_ISO, type KeyStep, type Layout } from './keyboard/layouts';
import { catalogo as catalogoApp, type Catalogo } from './lecciones/catalogo';
import { ID_REFUERZO } from './lecciones/ids';
import { teclaDeReposo } from './lecciones/tecnica';
import type { Curso, Lesson } from './lecciones/tipos';

export interface InfoTeclaDificultad {
  code: string;
  char: string;
  intentos: number;
  aciertos: number;
  precision: number; // 0–100
  msMedio: number;
  dominio: number; // 0–1
  /** Falla de verdad: ver `grupoDeTecla`. */
  esFloja: boolean;
}

/** Cómo va una tecla: con soltura, en camino o con fallos que conviene repasar. */
export type GrupoTecla = 'soltura' | 'camino' | 'repasar';

/**
 * En qué grupo está una tecla practicada, o `null` si no se ha practicado.
 *
 * «Repasar» es solo para las que se fallan: por debajo de la precisión mínima y con
 * intentos suficientes para que no sea mala suerte. Llevar pocos intentos o ir
 * despacio no es fallar, y decirle que repase a quien lo acierta todo desanima.
 */
export function grupoDeTecla(e: EstadoTecla | undefined): GrupoTecla | null {
  if (!e || e.intentos <= 0) return null;
  if (dominioDe(e) >= DOMINADA) return 'soltura';
  return e.intentos >= INTENTOS_MINIMOS && e.aciertos / e.intentos < PRECISION_MINIMA ? 'repasar' : 'camino';
}

export function charDeCodigo(code: string, layout: Layout = ES_ISO): string {
  for (const row of layout.rows) {
    for (const key of row) {
      if (key.code === code) {
        return key.base ?? key.label ?? code;
      }
    }
  }
  return code;
}

/**
 * Devuelve la lista de teclas practicadas ordenadas por dificultad:
 * primero las de menor dominio/precisión (las que más cuestan).
 */
export function obtenerTeclasOrdenadas(
  estados: ReadonlyMap<string, EstadoTecla>,
  layout: Layout = ES_ISO,
): InfoTeclaDificultad[] {
  const lista: InfoTeclaDificultad[] = [];

  for (const [code, e] of estados) {
    if (e.intentos <= 0) continue;
    const dominio = dominioDe(e);
    const precision = Math.round((e.aciertos / e.intentos) * 100);
    const msMedio = Math.round(e.msTotal / e.intentos);
    const char = charDeCodigo(code, layout);
    const esFloja = grupoDeTecla(e) === 'repasar';

    lista.push({
      code,
      char,
      intentos: e.intentos,
      aciertos: e.aciertos,
      precision,
      msMedio,
      dominio,
      esFloja,
    });
  }

  // Ordenar: primero menor dominio; si empatan, menor precisión; si empatan, más intentos
  lista.sort((a, b) => {
    if (a.dominio !== b.dominio) return a.dominio - b.dominio;
    if (a.precision !== b.precision) return a.precision - b.precision;
    return b.intentos - a.intentos;
  });

  return lista;
}

export interface EjercicioRefuerzo {
  id: string;
  titulo: string;
  focus: string;
  text: string;
  /** Qué se practica: el carácter de cada tecla, o la clave si no es una (`fallos.ts`). */
  teclasFlojas: string[];
  /**
   * El texto lleva relleno: la tecla sola, el gesto del dedo («j7j»), o tan pocas
   * palabras que hay que repetirlas.
   * No demuestra nada, así que se apunta aparte; ver `ids.ts`.
   */
  suelto?: boolean;
}

/**
 * Lo que hace falta saber de lo que cuesta para reforzarlo. En una letra, un carácter no
 * basta: la tecla del acento no se puede pedir suelta (`´`+`´` da `´´` en macOS y `´` en
 * GTK, hallazgo 2 de AGENTS.md), así que se practica en las vocales que acentúa; y el
 * espacio ya está entre dos palabras cualesquiera.
 */
interface Objetivo {
  /**
   * Las letras se practican con palabras sueltas; las mayúsculas, los signos y las cifras,
   * con frases enteras: fuera de la suya, «verte!» o «¿cómo» enseñan a escribir mal.
   */
  tipo: 'letra' | 'acento' | 'espacio' | 'mayusculas' | 'signo';
  /** Tal como se le nombra al alumno, con su artículo: «la E», «las comillas». */
  nombre: string;
  /** Lo que lo representa en `teclasFlojas`: el carácter, o `MAYUSCULAS`. */
  char: string;
  /** Los caracteres que lo ejercitan: las palabras y las frases se eligen por ellos. */
  caracteres: ReadonlySet<string>;
  pasos: ReadonlyMap<string, readonly KeyStep[]>;
}

type Indice = ReadonlyMap<string, readonly KeyStep[]>;

const conFrases = (o: Objetivo): boolean => o.tipo === 'mayusculas' || o.tipo === 'signo';

/** Una letra, el acento o el espacio, por su tecla. */
function objetivoDeTecla(code: string, index: Indice, layout: Layout): Objetivo | null {
  const char = charDeCodigo(code, layout);
  const propios = index.get(char);
  if (!propios) return null; // Intro, Mayús…: ningún carácter de una palabra se apunta a ellas.
  const tipo = char === ' ' ? 'espacio' : propios.length === 1 && propios[0].dead ? 'acento' : 'letra';
  const pasos = new Map<string, readonly KeyStep[]>();
  for (const [ch, p] of index) {
    if (tipo === 'espacio' || !p.some((paso) => paso.code === code)) continue;
    if (p.length === 1 && p[0].dead) continue;
    pasos.set(ch, p);
  }
  return { tipo, nombre: nombreTecla(code, layout), char, caracteres: new Set(pasos.keys()), pasos };
}

/** Lo que cuesta, por su clave (`claveDe`). `null` si esta distribución no lo escribe. */
function objetivoDeClave(clave: string, index: Indice, layout: Layout): Objetivo | null {
  if (esTecla(clave)) return objetivoDeTecla(clave, index, layout);
  const mayusculas = clave === MAYUSCULAS;
  const caracteres = mayusculas ? [...index.keys()].filter((ch) => /\p{Lu}/u.test(ch)) : [clave];
  const pasos = new Map(caracteres.flatMap((ch) => {
    const p = index.get(ch);
    // Un acento suelto no se pide nunca.
    return p && !(p.length === 1 && p[0].dead) ? [[ch, p] as const] : [];
  }));
  if (pasos.size === 0) return null;
  return {
    // La ü es una letra: sale en palabras sueltas («pingüino»).
    tipo: mayusculas ? 'mayusculas' : /\p{Ll}/u.test(clave) ? 'letra' : 'signo', nombre: nombreClave(clave, layout), char: clave,
    caracteres: new Set(pasos.keys()), pasos,
  };
}

/**
 * Qué se practica de una tecla que cuesta según el dominio, que solo sabe de teclas. En una
 * letra, ella; en la del 2, lo que ya se haya visto de lo que escribe (el 2, las comillas,
 * la arroba), porque no se sabe cuál de ellos falla.
 */
function objetivosDeTecla(code: string, vistos: ReadonlySet<string>, index: Indice, layout: Layout): Objetivo[] {
  const char = charDeCodigo(code, layout);
  const paso = index.get(char)?.[0];
  if (!paso) return [];
  if (paso.dead || claveDe(char, code) === code) return [objetivoDeTecla(code, index, layout)!];
  const tecla = layout.rows.flat().find((k) => k.code === code)!;
  return [tecla.base, tecla.shift, tecla.altgr].flatMap((ch) => {
    const o = ch !== undefined && vistos.has(ch) ? objetivoDeClave(ch, index, layout) : null;
    return o ? [o] : [];
  });
}

/** Los caracteres que ya han salido en las lecciones practicadas. */
const vistosEn = (lecciones: readonly Lesson[]): Set<string> =>
  new Set([' ', ...lecciones.flatMap((l) => [...l.nuevas, ...l.text])]);

/**
 * Las palabras que se le pueden pedir a esta persona: solo con lo que ya ha visto y las
 * teclas que se van a reforzar, que por algo tienen intentos. Sin esto, a quien solo ha
 * hecho la fila de reposo le pediría letras que nadie le ha enseñado. Limpias: en
 * minúscula y sin el signo que llevaran pegado en su frase.
 *
 * Solo del curso que se está siguiendo, y de las lecciones **practicadas**: la que está
 * abierta y sin hacer todavía no ha enseñado nada.
 */
function vocabularioAlcanzable(
  lecciones: readonly Lesson[],
  vistos: ReadonlySet<string>,
  objetivos: readonly Objetivo[],
  curso: Curso,
): string[] {
  const alcanzables = new Set(vistos);
  for (const o of objetivos) if (o.tipo === 'letra') alcanzables.add(o.char);
  // Con el acento, las vocales que ya se conocen: la tilde no enseña la `u` a nadie.
  for (const o of objetivos) {
    if (o.tipo !== 'acento') continue;
    for (const [ch, p] of o.pasos) {
      if (p.every((paso) => paso.dead || alcanzables.has(paso.char))) alcanzables.add(ch);
    }
  }
  const palabras = [...(curso.palabrasRefuerzo ?? []), ...lecciones.flatMap((l) => l.text.split(' '))]
    .map((p) => p.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''));
  return [...new Set(palabras)].filter((p) => /^\p{Ll}+$/u.test(p) && [...p].every((c) => alcanzables.has(c)));
}

const CIERRE: Readonly<Record<string, string>> = { '¿': '?', '¡': '!', '(': ')', '"': '"' };
const APERTURA: Readonly<Record<string, string>> = { '?': '¿', '!': '¡', ')': '(' };

/** Todo lo que se abre se cierra. */
function emparejada(frase: string): boolean {
  const n = (ch: string): number => [...frase].filter((c) => c === ch).length;
  return n('"') % 2 === 0 && Object.entries(APERTURA).every(([cierra, abre]) => n(cierra) === n(abre));
}

/** Las oraciones de un texto seguido, enteras. */
const oracionesDe = (texto: string): string[] => texto.split(/(?<=[.!?]["»)]*) +(?=[¿¡"(]*\p{Lu})/u);

/** Las frases de las lecciones practicadas; donde no las hay, las oraciones de su texto. */
function frasesAlcanzables(lecciones: readonly Lesson[], vistos: ReadonlySet<string>): string[] {
  return [...new Set(lecciones.flatMap((l) => l.frases ?? oracionesDe(l.text)))]
    .filter((f) => emparejada(f) && [...f].every((c) => vistos.has(c)));
}

const cuantos = (texto: string, o: Objetivo): number => [...texto].filter((c) => o.caracteres.has(c)).length;

/** Las palabras que más ejercitan esta tecla, de más a menos. */
function palabrasPara(o: Objetivo, vocabulario: readonly string[]): string[] {
  return vocabulario
    .map((palabra) => ({ palabra, veces: cuantos(palabra, o) }))
    .filter((p) => p.veces > 0)
    .sort((a, b) => b.veces - a.veces)
    .map((p) => p.palabra);
}

/** Las frases en las que más sale para lo que miden: una larga con una sola cansa. */
function frasesPara(o: Objetivo, frases: readonly string[]): string[] {
  return frases
    .map((frase) => ({ frase, peso: cuantos(frase, o) / frase.length }))
    .filter((f) => f.peso > 0)
    .sort((a, b) => b.peso - a.peso)
    .map((f) => f.frase);
}

/**
 * El gesto del dedo, como en el calentamiento: salir de la tecla de reposo y volver
 * («j7j»), los signos de pareja abriendo y cerrando («¡ñ!») y, en las mayúsculas, la
 * letra que ya se conoce delante («aA lL»). Vacío si haría falta algo que no se ha visto.
 */
function gestoDe(o: Objetivo, vistos: ReadonlySet<string>, index: Indice, layout: Layout): string[] {
  if (o.tipo === 'mayusculas') {
    const letras = layout.rows.flat()
      .filter((k) => k.base !== undefined && /\p{Ll}/u.test(k.base) && vistos.has(k.base) && index.has(k.base.toUpperCase()))
      .sort((a, b) => Number(Boolean(b.home)) - Number(Boolean(a.home)));
    const izq = letras.filter((k) => k.finger.startsWith('l-'));
    const der = letras.filter((k) => k.finger.startsWith('r-')).reverse();
    // Alternando manos: la Mayús que se mantiene cambia en cada letra.
    return izq.flatMap((k, i) => (der[i] ? [k, der[i]] : [k])).slice(0, 6)
      .map((k) => k.base! + k.base!.toUpperCase());
  }
  const reposo = (ch: string): string => {
    const base = teclaDeReposo(index.get(ch)![0].finger, layout)?.base ?? '';
    return vistos.has(base) ? base : '';
  };
  const abre = APERTURA[o.char] ?? o.char;
  const cierra = CIERRE[abre];
  if (cierra === undefined) {
    const base = reposo(o.char);
    return base ? [base + o.char + base] : [];
  }
  if (![abre, cierra].every((ch) => ch === o.char || vistos.has(ch))) return [];
  const base = reposo(abre) || reposo(cierra);
  return base ? [abre + base + cierra] : [];
}

/**
 * Por turnos: si se ordenaran todas juntas, las palabras llenas de `a` dejarían
 * fuera a las de la tecla que se pide a su lado, y el título prometería algo que
 * el texto no trae.
 */
function repartir(listas: readonly (readonly string[])[], cuantas: number): string[] {
  const elegidas = new Set<string>();
  for (let vuelta = 0; elegidas.size < cuantas && listas.some((l) => vuelta < l.length); vuelta++) {
    for (const lista of listas) {
      if (vuelta < lista.length && elegidas.size < cuantas) elegidas.add(lista[vuelta]);
    }
  }
  return [...elegidas];
}

/** Las mismas piezas en bucle hasta llegar a `n`. */
const enBucle = (piezas: readonly string[], n: number): string[] =>
  Array.from({ length: n }, (_, i) => piezas[i % piezas.length]);

/** Por debajo de esto el texto se repite, y lo repetido no demuestra destreza. */
const MIN_PALABRAS_DISTINTAS = 10;
/** Lo mismo con frases, que llevan varias palabras cada una. */
const MIN_FRASES = 6;
/** Más cosas a la vez ya no es un refuerzo. */
const MAX_OBJETIVOS = 4;

/** Monta el ejercicio para esos objetivos. `null` si ninguno se puede practicar. */
function componer(
  objetivos: readonly Objetivo[],
  lecciones: readonly Lesson[],
  curso: Curso,
  index: Indice,
  layout: Layout,
): EjercicioRefuerzo | null {
  const vistos = vistosEn(lecciones);
  const vocabulario = vocabularioAlcanzable(lecciones, vistos, objetivos, curso);
  const conPalabras = objetivos
    .filter((o) => o.tipo === 'letra' || o.tipo === 'acento')
    .map((o) => ({ o, palabras: palabrasPara(o, vocabulario) }))
    .filter((x) => x.palabras.length > 0);

  const alcanzables = frasesAlcanzables(lecciones, vistos);
  const deFrases = objetivos.filter(conFrases)
    .map((o) => ({ o, frases: frasesPara(o, alcanzables), gesto: gestoDe(o, vistos, index, layout) }))
    .filter((x) => x.frases.length + x.gesto.length > 0);

  let suelto = false;
  let palabras: string[] = [];
  let cubiertos: Objetivo[];

  // Si además hay letras, menos frases: entre todo no puede ser más largo que una lección.
  const frases = repartir(deFrases.map((x) => x.frases), MIN_FRASES);
  const porCabeza = deFrases.length > 0 ? Math.ceil(MIN_FRASES / (deFrases.length + (conPalabras.length > 0 ? 1 : 0))) : 0;
  const gestos = deFrases.flatMap(({ frases: suyas, gesto }) => (
    suyas.length >= porCabeza || gesto.length === 0 ? []
      : enBucle(gesto, suyas.length > 0 ? Math.max(3, porCabeza - suyas.length) : MIN_FRASES)
  ));
  if (gestos.length > 0) suelto = true;

  if (conPalabras.length > 0 || deFrases.length > 0) {
    if (conPalabras.length > 0) {
      const cuantas = deFrases.length > 0 ? 8 : 15;
      const minimo = deFrases.length > 0 ? MIN_FRASES : MIN_PALABRAS_DISTINTAS;
      palabras = repartir(conPalabras.map((x) => x.palabras), cuantas);
      // Muy pocas palabras se acabarían antes de poder medir nada. Pero «ka kas ka kas»
      // tampoco es vocabulario, aunque sean palabras: seis repeticiones de lo mismo
      // retirarían la K de un solo ejercicio. Se apunta aparte, igual que la tecla sola.
      if (palabras.length < minimo) {
        palabras = enBucle(palabras, deFrases.length > 0 ? 8 : 12);
        suelto = true;
      }
    } else if (frases.length < MIN_FRASES) suelto = true;
    cubiertos = objetivos.filter((o) => o.tipo === 'espacio'
      || conPalabras.some((x) => x.o === o) || deFrases.some((x) => x.o === o));
  } else if (objetivos.some((o) => o.tipo === 'espacio') && vocabulario.length > 0) {
    // Las palabras cortas, que son las que más espacios piden por letra. Sin las de una
    // letra, si hay de sobra: «y a o» no es leer.
    const largas = vocabulario.filter((p) => p.length >= 2);
    const base = largas.length >= MIN_PALABRAS_DISTINTAS ? largas : vocabulario;
    palabras = [...base].sort((a, b) => [...a].length - [...b].length).slice(0, 15);
    if (palabras.length < MIN_PALABRAS_DISTINTAS) { palabras = enBucle(palabras, 12); suelto = true; }
    cubiertos = objetivos.filter((o) => o.tipo === 'espacio');
  } else {
    // Sin ninguna palabra posible se practica la letra sola, pero sigue siendo un
    // ejercicio: suelta se acabaría antes de poder medir nada. Con el acento no se puede
    // (ver `Objetivo`), y como esto no es vocabulario, va con su propio identificador: no
    // retira letras ni fija marcas.
    cubiertos = objetivos.filter((o) => o.tipo === 'letra');
    if (cubiertos.length === 0) return null;
    palabras = enBucle(cubiertos.map((o) => o.char.repeat(3)), 12);
    suelto = true;
  }

  // El gesto primero, para llegar a las frases con el camino hecho. Las listas de nombres
  // no acaban en punto: detrás de las oraciones, o parecerían el principio de la siguiente.
  const acabada = (f: string): boolean => /[.!?]["»)]*$/.test(f);
  const texto = [...gestos, ...frases.filter(acabada), ...frases.filter((f) => !acabada(f)), ...palabras];

  return {
    id: ID_REFUERZO,
    // Las mismas palabras que el botón del resultado que trae hasta aquí.
    titulo: `Practicar ${enumerar(cubiertos.map((o) => o.nombre))}`,
    focus: suelto
      ? 'Unas pocas repeticiones, para que el dedo aprenda el camino. Sin prisa.'
      : deFrases.length > 0
        ? 'Un texto escogido para que salgan a menudo. Sin prisa: lo primero es acertar.'
        : 'Palabras escogidas para que salgan a menudo. Sin prisa: lo primero es acertar.',
    text: texto.join(' '),
    teclasFlojas: cubiertos.map((o) => o.char),
    suelto,
  };
}

const cursoDe = (id: string | undefined, catalogo: Catalogo): Curso =>
  catalogo.cursos.find((c) => c.id === id) ?? catalogo.principal;

/**
 * Genera un ejercicio de práctica cargado con las teclas que más le cuestan al
 * alumno, dentro de un curso (el principal si no se dice). `practicadas` son las
 * lecciones con alguna sesión, superadas o no: solo se pide lo que ya salió en ellas.
 * Devuelve null si ninguna tecla se puede practicar con eso.
 */
export function generarEjercicioRefuerzo(
  estados: ReadonlyMap<string, EstadoTecla>,
  practicadas: ReadonlySet<string> = new Set(),
  layout: Layout = ES_ISO,
  cursoId?: string,
  catalogo: Catalogo = catalogoApp,
): EjercicioRefuerzo | null {
  const curso = cursoDe(cursoId, catalogo);
  const lecciones = curso.lecciones.filter((l) => practicadas.has(l.id));
  const vistos = vistosEn(lecciones);
  const index = buildIndex(layout);
  const practicables = obtenerTeclasOrdenadas(estados, layout)
    .map((t) => ({ t, objetivos: objetivosDeTecla(t.code, vistos, index, layout) }))
    .filter((x) => x.objetivos.length > 0);

  const flojas = practicables.filter((x) => x.t.esFloja);
  const objetivos = (flojas.length > 0 ? flojas : practicables).flatMap((x) => x.objetivos);
  return componer(objetivos.slice(0, MAX_OBJETIVOS), lecciones, curso, index, layout);
}

/**
 * Un refuerzo para lo que más costó en el intento que acaba de terminar, por su clave y
 * en el orden en que se nombra. Es el mismo ejercicio que el de las teclas flojas, con el
 * mismo límite (solo lo ya practicado), pero elegido por lo de ahora y no por la media de
 * semanas del dominio. `null` si nada de eso se puede practicar.
 */
export function generarRefuerzoDeTeclas(
  teclas: readonly { code: string; fallos: number }[],
  practicadas: ReadonlySet<string> = new Set(),
  layout: Layout = ES_ISO,
  cursoId?: string,
  catalogo: Catalogo = catalogoApp,
): EjercicioRefuerzo | null {
  const curso = cursoDe(cursoId, catalogo);
  const index = buildIndex(layout);
  const objetivos = teclas.filter((t) => t.fallos > 0).slice(0, MAX_OBJETIVOS).flatMap((t) => {
    const o = objetivoDeClave(t.code, index, layout);
    return o ? [o] : [];
  });
  return componer(objetivos, curso.lecciones.filter((l) => practicadas.has(l.id)), curso, index, layout);
}
