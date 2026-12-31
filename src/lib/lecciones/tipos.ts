/** Una lección del temario. Son datos: nada aquí sabe de progreso ni de vistas. */
export interface Lesson {
  id: string;
  title: string;
  /** Qué se practica y por qué, en una línea, para que el alumno lo sepa. */
  focus: string;
  /**
   * Teclas que estrena esta lección. El texto solo usa estas y las anteriores
   * del mismo curso; `garantias.ts` lo comprueba.
   */
  nuevas: string;
  /** Porcentaje de palabras del idioma escribibles al terminarla. */
  cobertura: number;
  /**
   * Texto revisado a mano. Es el del primer intento y el de referencia de los
   * tests; a partir del segundo, `generador.ts` saca uno nuevo cada vez.
   */
  text: string;
  /**
   * Frases completas con las que componer los intentos siguientes, para las
   * lecciones en las que las palabras sueltas no sirven (mayúsculas, signos,
   * cifras). Se pegan unas detrás de otras, así que cada una acaba en su signo o,
   * donde la puntuación no se ha enseñado, es un grupo de nombres propios. Solo usan
   * teclas ya enseñadas; `garantias.ts` comprueba las dos cosas. Sin
   * ellas, una lección que ya no estrena letras conserva siempre su texto.
   */
  frases?: readonly string[];
}

/**
 * Un tramo del curso con nombre, para que el camino no sea una lista de dieciséis.
 * Solo sirve para orientarse: no cambia el orden ni lo que se desbloquea.
 */
export interface Etapa {
  titulo: string;
  /**
   * Identificador de su primera lección. Llega hasta donde empiece la etapa siguiente,
   * así que una lección nueva al final del curso cae sola en la última.
   */
  desde: string;
}

/**
 * Una parte de la prueba «Busca tu punto de partida». Su texto está escrito a mano:
 * superarla da por superadas todas sus lecciones, así que tiene que tocar de verdad lo
 * que enseñan. `garantias.ts` lo comprueba en cualquier curso.
 */
export interface ParteColocacion {
  titulo: string;
  /**
   * Última lección que cubre. Empieza donde acaba la parte anterior, y la última parte
   * llega al final del curso: al añadirle una lección hay que ampliarla.
   */
  hasta: string;
  /** Frases o listas completas, de 12 a 18 palabras, solo con lo enseñado hasta ahí. */
  texto: string;
}

/**
 * Un recorrido completo. Cada curso se desbloquea por su cuenta y acumula sus
 * propias teclas: lo aprendido en otro curso no le cuenta al alfabeto de este.
 */
export interface Curso {
  /** Único entre cursos. No se guarda en el histórico; las lecciones sí. */
  id: string;
  titulo: string;
  /** Nombre del idioma tras «del» y «en»: «45% del español». */
  idioma: string;
  lecciones: readonly Lesson[];
  /** Palabras extra para la práctica continua, aparte de las de las lecciones. */
  vocabulario?: readonly string[];
  /** Palabras extra para el refuerzo de teclas, aparte de las de las lecciones. */
  palabrasRefuerzo?: readonly string[];
  /**
   * Las palabras más frecuentes del idioma, de más a menos, para coger
   * soltura (`fluidez.ts`). Sin ellas, se usa el vocabulario de las lecciones.
   */
  frecuentes?: readonly string[];
  /** Pares de letras que más se encadenan; cada uno se practica con palabras de `frecuentes`. */
  bigramas?: readonly string[];
  /**
   * Última lección en la que se estrenan letras. Hasta ella la cobertura debe
   * subir y no se estrenan más de cinco teclas de golpe. Sin este campo, esas
   * dos garantías se aplican a todo el curso.
   */
  finAlfabeto?: string;
  /** Las etapas, en orden. Sin ellas, el camino enseña el curso seguido. */
  etapas?: readonly Etapa[];
  /** Las partes de la prueba de nivel, en orden. Sin ellas, hay una por lección. */
  colocacion?: readonly ParteColocacion[];
}
