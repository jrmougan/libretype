import { describe, it, expect, vi, afterEach } from "vitest";
import { flushSync, mount, tick, unmount } from "svelte";
import Progreso from "./Progreso.svelte";
import { LESSONS } from "../lessons";
import { FILA_DISPONIBLE, PCT_OBJETIVO, SIN_PRESION } from "../storage/objetivos";
import type { Sesion } from "../storage/progreso";

let componente: ReturnType<typeof Progreso> | undefined;

afterEach(async () => {
  if (componente) await unmount(componente);
  componente = undefined;
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

const sesionPrueba: Sesion = {
  leccion: "reposo",
  ppm: 40,
  pctAcierto: 95,
  aciertos: 38,
  escritos: 40,
  ms: 60000,
  terminadaEn: "2026-09-01T12:00:00.000Z",
};

describe("Progreso.svelte - Aviso de degradación (Issue #29)", () => {
  it("muestra el aviso veraz de degradación cuando errorAlmacen es true", () => {
    componente = mount(Progreso, {
      target: document.body,
      props: {
        sesiones: [],
        lecciones: LESSONS,
        errorAlmacen: true,
      },
    });
    flushSync();

    const alerta = document.querySelector("[role='alert']");
    expect(alerta).not.toBeNull();
    expect(alerta?.textContent).toContain("No se ha podido abrir la base de datos de este equipo");
    expect(alerta?.textContent?.replace(/\s+/g, " ")).toContain("almacén provisional de la aplicación");
  });

});

describe("Progreso.svelte - Evolución temporal (Issue #26) y Teclas flojas (Issue #22)", () => {
  it("muestra la evolución temporal y los días practicados", () => {
    componente = mount(Progreso, {
      target: document.body,
      props: {
        sesiones: [sesionPrueba],
        lecciones: LESSONS,
      },
    });
    flushSync();

    const dtDias = [...document.querySelectorAll(".detalle dt")].find(
      (dt) => dt.textContent?.includes("Días practicados"),
    );
    expect(dtDias).toBeDefined();
    expect(dtDias?.nextElementSibling?.textContent).toContain("1");

    // La racha que volvía a 0 se cambió por constancia semanal, y una semana sin
    // practicar ni se menciona: nada que perder.
    const rotulos = [...document.querySelectorAll("dl.global dt")].map((dt) => dt.textContent);
    expect(rotulos).toEqual(["Teclas con soltura", "Tiempo practicando"]);
    expect(rotulos.join(" ")).not.toMatch(/racha/i);

    const tituloEvolucion = document.querySelector("#titulo-evolucion");
    expect(tituloEvolucion).not.toBeNull();
    expect(tituloEvolucion?.textContent).toBe("Día a día");
  });

  it("un día de refuerzo con texto repetido no se atribuye al alumno", () => {
    componente = mount(Progreso, {
      target: document.body,
      props: {
        sesiones: [{ ...sesionPrueba, leccion: "refuerzo-suelto" }],
        lecciones: LESSONS,
      },
    });
    flushSync();

    // Ese texto lo generó la aplicación: «textos tuyos» sería falso.
    const fila = document.querySelector("#titulo-evolucion")?.closest("section")?.querySelector("tbody tr");
    expect(fila?.textContent).toContain("solo textos a medida");
    expect(document.body.textContent).not.toContain("textos tuyos");
  });

  it("el mapa marca la tecla que se falla y permite practicarla", async () => {
    const onPracticarRefuerzo = vi.fn();
    const teclas = new Map([
      ["KeyP", { intentos: 10, aciertos: 6, msTotal: 8000 }], // floja (60%)
      ["KeyA", { intentos: 15, aciertos: 15, msTotal: 4000 }], // dominada (100%)
    ]);

    componente = mount(Progreso, {
      target: document.body,
      props: {
        sesiones: [sesionPrueba],
        lecciones: LESSONS,
        teclas,
        onPracticarRefuerzo,
      },
    });
    flushSync();

    expect(document.querySelector('.mapa [data-code="KeyP"]')?.getAttribute("data-grupo")).toBe("repasar");
    expect(document.querySelector('.mapa li[data-grupo="repasar"]')?.textContent?.trim()).toBe("Conviene repasar: 1. la P");

    // Comprobar que existe el botón de refuerzo y funciona
    const btnRefuerzo = document.querySelector(".btn-refuerzo") as HTMLButtonElement;
    expect(btnRefuerzo.textContent).toBe("Practicar las que cuestan");

    btnRefuerzo.click();
    await tick();

    expect(onPracticarRefuerzo).toHaveBeenCalled();
    const arg = onPracticarRefuerzo.mock.calls[0][0];
    expect(arg.id).toBe("refuerzo");
    expect(arg.teclasFlojas).toContain("p");
  });
});

describe("Progreso.svelte - El umbral nunca se muestra como número aislado (Issue #54)", () => {
  const RE_UMBRAL = new RegExp(`\\b${PCT_OBJETIVO}\\s*%`);
  const RE_SIN_PRESION = new RegExp(SIN_PRESION.join("|"), "i");

  function montar(sesiones: readonly Sesion[]): void {
    componente = mount(Progreso, {
      target: document.body,
      props: { sesiones, lecciones: LESSONS },
    });
    flushSync();
  }

  /**
   * Recorre el DOM montado en vez de mirar solo los sitios conocidos: si una
   * vista nueva habla del objetivo y suelta la cifra, falla aquí. Las marcas de
   * la tabla no cuentan, porque un porcentaje conseguido no es el objetivo.
   */
  function ningunaCifraSuelta(): void {
    const menciones = [...document.querySelectorAll<HTMLElement>("body *")]
      .filter((el) => /objetivo/i.test(el.textContent ?? ""));
    expect(menciones.length).toBeGreaterThan(0);
    for (const el of menciones) {
      const texto = el.textContent ?? "";
      if (!RE_UMBRAL.test(texto)) continue;
      expect(texto, `<${el.tagName.toLowerCase()}> enseña el umbral sin quitar presión`)
        .toMatch(RE_SIN_PRESION);
    }
  }

  it("sin lecciones superadas anuncia el umbral una sola vez y sin velocidad mínima", () => {
    montar([{ ...sesionPrueba, pctAcierto: 60 }]);

    const nota = document.querySelector("p.nota");
    expect(nota?.textContent).toContain(`${PCT_OBJETIVO}% de precisión`);
    expect(nota?.textContent).toMatch(RE_SIN_PRESION);
    // Encima de la tabla de lecciones, no en la primera vista.
    expect(nota?.closest("details")).not.toBeNull();
    expect(nota?.nextElementSibling?.querySelector("table")).not.toBeNull();
    ningunaCifraSuelta();
  });

  it("con lecciones superadas no repite el umbral en ninguna fila de la tabla", () => {
    montar([sesionPrueba, { ...sesionPrueba, leccion: LESSONS[1].id, pctAcierto: 60 }]);

    const etiquetas = [...document.querySelectorAll("tbody th small")]
      .map((small) => small.textContent ?? "");
    expect(etiquetas).toContain("Superada");
    expect(etiquetas).toContain(FILA_DISPONIBLE);
    for (const etiqueta of etiquetas) {
      expect(etiqueta, `«${etiqueta}» mete una cifra en la fila`).not.toMatch(/\d/);
    }
    ningunaCifraSuelta();
  });

  it("una marca clavada en el umbral no se confunde con el objetivo", () => {
    montar([{ ...sesionPrueba, pctAcierto: 90, aciertos: 36 }]);

    const fila = document.querySelector("tbody tr");
    expect(fila?.textContent).toContain("90%");
    expect(fila?.textContent).not.toMatch(/objetivo/i);
    ningunaCifraSuelta();
  });
});

describe("Progreso.svelte - Intentos hasta superar (Issue #53)", () => {
  function montar(sesiones: readonly Sesion[]): void {
    componente = mount(Progreso, {
      target: document.body,
      props: {
        sesiones,
        lecciones: LESSONS,
      },
    });
    flushSync();
  }

  /** La columna se busca por su cabecera: no depende de cuántas haya ni de dónde. */
  function columnaHastaSuperar(): number {
    return [...document.querySelectorAll("thead th")]
      .findIndex((th) => th.textContent?.trim() === "Hasta superar");
  }

  function celdaDe(titulo: string, columna: number): string | undefined {
    const fila = [...document.querySelectorAll("tbody tr")]
      .find((tr) => tr.querySelector("th")?.textContent?.includes(titulo));
    return fila?.children[columna]?.textContent?.replace(/\s+/g, " ").trim();
  }

  it("enseña lo que costó superar cada lección, sin el repaso posterior", () => {
    const dia = (n: number) => `2026-09-0${n}T12:00:00.000Z`;
    montar([
      { ...sesionPrueba, pctAcierto: 60, aciertos: 24, terminadaEn: dia(1) },
      { ...sesionPrueba, pctAcierto: 75, aciertos: 30, terminadaEn: dia(2) },
      { ...sesionPrueba, pctAcierto: 95, terminadaEn: dia(3) },
      // Repaso de una lección ya superada: suma en «Intentos» y no debe sumar
      // aquí, que es justo por lo que esa columna no sirve para comparar.
      { ...sesionPrueba, pctAcierto: 100, aciertos: 40, terminadaEn: dia(4) },
      { ...sesionPrueba, leccion: "tildes", pctAcierto: 50, aciertos: 20, terminadaEn: dia(5) },
    ]);

    const col = columnaHastaSuperar();
    expect(col).toBeGreaterThan(0);
    expect(celdaDe("Fila de reposo", col)).toBe("3");
    expect(celdaDe("Fila de reposo", col - 1)).toBe("4");
    expect(celdaDe("Tildes", col)).toContain("1");
    expect(celdaDe("Tildes", col)).toContain("sin superar");
  });

  it("lo que no es una lección del temario no tiene nada que superar", () => {
    montar([
      sesionPrueba,
      { ...sesionPrueba, leccion: "practica-continua", terminadaEn: "2026-09-02T12:00:00.000Z" },
    ]);

    const col = columnaHastaSuperar();
    // Con el mismo nombre que en Inicio.
    expect(celdaDe("Repasar lo aprendido", col)).toBe("—");
    // Y lo que no se ha practicado no ocupa una fila entera de rayas.
    expect(celdaDe("Las vocales que mandan", col)).toBeUndefined();
  });
});

describe("Progreso: lecciones personalizadas", () => {
  const AHORA = "2026-09-02T12:00:00.000Z";
  const sesionDe = (leccion: string, extra: Partial<Sesion> = {}): Sesion => ({
    leccion, ppm: 40, pctAcierto: 95, aciertos: 95, escritos: 100, ms: 60000, terminadaEn: AHORA, ...extra,
  });
  const propia = (id: string, titulo: string, borradaEn: string | null = null) => ({
    id, titulo, descripcion: "", texto: borradaEn ? "" : "una frase", creadaEn: AHORA, actualizadaEn: AHORA, borradaEn,
  });
  const montar = (sesiones: Sesion[], extra: Record<string, unknown> = {}) => {
    const c = mount(Progreso, {
      target: document.body,
      props: { sesiones, lecciones: LESSONS, ...extra },
    });
    flushSync();
    return c;
  };
  const seccion = () => document.querySelector("section[aria-labelledby='titulo-propias']");

  afterEach(() => document.body.replaceChildren());

  it("las enseña aparte, con su nombre, y no como lección retirada", async () => {
    const c = montar([sesionDe("propia:a")], { leccionesPropias: [propia("propia:a", "Refranes")] });
    expect(seccion()?.textContent).toContain("Refranes");
    expect(seccion()?.textContent).not.toContain("lección borrada");
    expect(document.body.textContent).not.toContain("lección retirada");
    await unmount(c);
  });

  it("borrada sigue saliendo con su nombre", async () => {
    const c = montar([sesionDe("propia:a")], { leccionesPropias: [propia("propia:a", "Refranes", AHORA)] });
    expect(seccion()?.textContent).toContain("Refranes");
    expect(seccion()?.textContent).toContain("lección borrada");
    await unmount(c);
  });

  it("si no se conoce el nombre, lo dice sin enseñar el identificador", async () => {
    const c = montar([sesionDe("propia:perdida")]);
    expect(seccion()?.textContent).toContain("Lección sin nombre");
    expect(document.body.textContent).not.toContain("propia:perdida");
    await unmount(c);
  });

  it("no cuentan como lección practicada del temario ni fijan la mejor marca", async () => {
    const c = montar([sesionDe("propia:a", { ppm: 900 })], { leccionesPropias: [propia("propia:a", "Refranes")] });
    expect(document.querySelector(".resumen")!.textContent).toContain("Todavía no has superado ninguna lección");
    expect(document.querySelector(".totales")!.textContent).toContain("Mejor marcatodavía sin marca");
    expect(document.querySelector('[aria-label="Marca por lección"]')).toBeNull();
    expect(seccion()?.textContent).toContain("900");
    await unmount(c);
  });

  it("sin marca todavía lo dice en su fila", async () => {
    const c = montar([sesionDe("propia:a", { pctAcierto: 50 })], { leccionesPropias: [propia("propia:a", "Refranes")] });
    expect(seccion()?.textContent).toContain("sin marca todavía");
    await unmount(c);
  });

  it("sin histórico de lecciones propias no hay sección", async () => {
    const c = montar([sesionDe("reposo")]);
    expect(seccion()).toBeNull();
    await unmount(c);
  });

  it("un id de una copia dañada no pinta lo que hereda Object.prototype", async () => {
    const c = montar(["constructor", "toString", "__proto__"].map((id) => sesionDe(id)));
    const filas = [...document.querySelectorAll("tr.retirada")].map((f) => f.textContent ?? "");
    expect(filas).toHaveLength(3);
    for (const f of filas) {
      expect(f).toContain("lección retirada");
      expect(f).not.toContain("native code");
      expect(f).not.toContain("[object");
    }
    await unmount(c);
  });

  it("si no hay ejercicio posible lo dice, en vez de no hacer nada", async () => {
    const onPracticarRefuerzo = vi.fn();
    const c = mount(Progreso, {
      target: document.body,
      props: {
        sesiones: [sesionDe("reposo")],
        lecciones: LESSONS,
        teclas: new Map([["Enter", { intentos: 20, aciertos: 8, msTotal: 20000 }]]),
        onPracticarRefuerzo,
      },
    });
    flushSync();
    const estado = document.querySelector(".estado-refuerzo")!;
    expect(estado.getAttribute("role")).toBe("status");
    expect(estado.textContent?.trim()).toBe("");
    (document.querySelector(".btn-refuerzo") as HTMLButtonElement).click();
    flushSync();
    expect(onPracticarRefuerzo).not.toHaveBeenCalled();
    expect(estado.textContent).toContain("Todavía no hay palabras");
    await unmount(c);
  });

  it("enlaza con la gestión", async () => {
    const onGestionarLecciones = vi.fn();
    const c = montar([sesionDe("propia:a")], { onGestionarLecciones });
    [...seccion()!.querySelectorAll("button")].find((b) => b.textContent === "Gestionar")!.click();
    expect(onGestionarLecciones).toHaveBeenCalledOnce();
    await unmount(c);
  });
});


describe("Progreso: los modos de práctica no son lecciones retiradas", () => {
  it("el refuerzo sale con su nombre y sin la nota de versión anterior", () => {
    const base = { ppm: 30, pctAcierto: 95, aciertos: 95, escritos: 100, ms: 1000, terminadaEn: "2026-09-01T10:00:00.000Z" };
    componente = mount(Progreso, {
      target: document.body,
      props: {
        sesiones: [{ ...base, leccion: "reposo" }, { ...base, leccion: "refuerzo" }],
        lecciones: LESSONS,
      },
    });
    const fila = document.querySelector("tr.retirada")!;
    expect(fila.textContent).toContain("Practicar unas teclas");
    expect(fila.textContent).toContain("práctica libre");
    expect(fila.textContent).not.toContain("retirada");
    expect(document.body.textContent).not.toContain("versión anterior");
  });
});

describe("Progreso.svelte - comparado con uno mismo", () => {
  const dominada = { intentos: 20, aciertos: 20, msTotal: 20 * 250 };
  const dia = (fecha: string, extra: Partial<Sesion> = {}): Sesion =>
    ({ ...sesionPrueba, terminadaEn: `${fecha}T12:00:00.000Z`, ...extra });

  function montar(sesiones: Sesion[], teclas = new Map<string, typeof dominada>()): void {
    componente = mount(Progreso, {
      target: document.body,
      props: { sesiones, lecciones: LESSONS, teclas },
    });
    flushSync();
  }

  it("abre con una frase que resume lo conseguido y dice cuántas teclas salen con soltura", () => {
    montar([sesionPrueba], new Map([["KeyA", dominada], ["KeyS", dominada]]));
    const resumen = document.querySelector(".resumen")?.textContent ?? "";
    expect(resumen).toContain(`Has superado 1 de ${LESSONS.length} lecciones`);
    expect(resumen).toContain("ya te salen 2 teclas con soltura");
    // La aplicación no sabe dónde mira nadie.
    expect(document.body.textContent).not.toContain("sin mirar");
    // Con «reposo» superada está abierta la segunda: asdfjklñ más la e y la o.
    const dt = [...document.querySelectorAll("dl.global dt")].find((x) => x.textContent === "Teclas con soltura");
    expect(dt?.nextElementSibling?.textContent?.replace(/\s+/g, " ").trim()).toBe("2 de 10");
  });

  it("la gráfica es una imagen con nombre y descripción, y conserva la tabla como alternativa", () => {
    montar([dia("2026-09-01", { ppm: 10 }), dia("2026-09-02", { ppm: 20 }), dia("2026-09-03", { ppm: 30 })]);
    const svg = document.querySelector(".grafica svg")!;
    expect(svg.getAttribute("role")).toBe("img");
    const [idTitulo, idDesc] = svg.getAttribute("aria-labelledby")!.split(" ");
    expect(document.getElementById(idTitulo)?.textContent).toBe("Palabras por minuto, media de cada día");
    const desc = document.getElementById(idDesc)?.textContent ?? "";
    expect(desc).toContain("3 días con práctica");
    expect(desc).toContain("El primero, 10 palabras por minuto de media; el último, 30");
    expect(svg.querySelectorAll("rect.barra")).toHaveLength(3);
    // Sin metas ni líneas de objetivo: una sola línea, la base.
    expect(svg.querySelectorAll("line")).toHaveLength(1);
    expect(document.querySelector("#titulo-evolucion")?.closest("section")?.querySelector("table")).not.toBeNull();
  });

  it("un día solo con una lección propia no cuenta: con uno del temario sale la frase, no la gráfica", () => {
    montar([dia("2026-09-01", { ppm: 10 }), dia("2026-09-02", { leccion: "propia:abc", ppm: 99 })]);
    expect(document.querySelectorAll(".grafica rect.barra")).toHaveLength(0);
    expect(document.querySelector(".grafica")?.textContent).toContain("Cuando practiques otro día");
  });

  it("compara con los comienzos solo cuando hay historia, y sin la última sesión como vara", () => {
    montar([sesionPrueba]);
    expect(document.querySelector("#titulo-comparacion")).toBeNull();
  });

  it("con historia suficiente dice lo que ha mejorado frente a los comienzos", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-21T18:00:00Z"));
    try {
      montar([dia("2026-09-01", { pctAcierto: 86, ppm: 6 }), dia("2026-09-21", { pctAcierto: 97, ppm: 16 })]);
      const bloque = document.querySelector("#titulo-comparacion")?.closest("section");
      expect(bloque?.textContent).toContain("Tu precisión media ha pasado del 86% de tus primeros días al 97% de esta semana.");
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Progreso.svelte - sesiones recuperadas del respaldo", () => {
  it("dice cuántas sesiones se han recuperado tras un fallo de la base de datos", () => {
    componente = mount(Progreso, {
      target: document.body,
      props: { sesiones: [sesionPrueba], lecciones: LESSONS, recuperadas: 3 },
    });
    flushSync();
    expect(document.querySelector(".recuperadas")?.textContent?.replace(/\s+/g, " "))
      .toContain("Se han recuperado 3 prácticas que se guardaron de forma provisional");
  });

  it("sin nada recuperado no dice nada", () => {
    componente = mount(Progreso, {
      target: document.body,
      props: { sesiones: [sesionPrueba], lecciones: LESSONS },
    });
    flushSync();
    expect(document.querySelector(".recuperadas")).toBeNull();
  });
});

describe("Progreso.svelte - dirección visual 1a", () => {
  function montar(props: Record<string, unknown> = {}) {
    componente = mount(Progreso, {
      target: document.body,
      props: { sesiones: [sesionPrueba], lecciones: LESSONS, ...props },
    });
    flushSync();
  }

  const filaDe = (titulo: string) => [...document.querySelectorAll("tbody tr")]
    .find((tr) => tr.querySelector("th")?.textContent?.includes(titulo))!;

  /** Las tres primeras practicadas, y solo la primera superada. */
  const TRES = LESSONS.slice(0, 3).map((l, i) => ({ ...sesionPrueba, leccion: l.id, pctAcierto: i === 0 ? 95 : 60 }));

  it("la insignia de cada fila acompaña a su etiqueta escrita", () => {
    montar({ sesiones: TRES });
    const reposo = filaDe(LESSONS[0].title).querySelector(".insignia")!;
    expect(reposo.getAttribute("aria-hidden")).toBe("true");
    expect(reposo.textContent).toBe("✓");
    expect(filaDe(LESSONS[0].title).querySelector("small")?.textContent).toBe("Superada");
    expect(filaDe(LESSONS[1].title).querySelector(".insignia")?.textContent).toBe("›");
    expect(filaDe(LESSONS[1].title).querySelector("small")?.textContent).toBe(FILA_DISPONIBLE);
    expect(filaDe(LESSONS[2].title).querySelector(".insignia")?.textContent).toBe("");
    expect(filaDe(LESSONS[2].title).querySelector("small")?.textContent).toContain("Se abre al superar la anterior");
  });

  it("marca la lección en curso con texto además del fondo", () => {
    montar({ sesiones: TRES, leccionActual: LESSONS[1].id });
    expect(filaDe(LESSONS[1].title).classList.contains("actual")).toBe(true);
    expect(filaDe(LESSONS[1].title).querySelector("th")?.textContent).toContain("Estás aquí");
    expect(document.querySelectorAll("tr.actual")).toHaveLength(1);
  });

  it("sin lección en curso (práctica libre, lección propia) no marca ninguna fila", () => {
    montar();
    expect(document.querySelectorAll("tr.actual")).toHaveLength(0);
    expect(document.querySelector(".progreso")?.textContent).not.toContain("Estás aquí");
  });

  it("la cifra de la semana solo lleva el color de celebración con ese tono", async () => {
    const sesiones = [{ ...sesionPrueba, terminadaEn: new Date().toISOString() }];
    montar({ sesiones });
    expect(document.querySelector(".global .constancia")).toBeNull();
    await unmount(componente!);
    document.body.replaceChildren();
    montar({ sesiones, celebra: true });
    expect(document.querySelector(".global .constancia dt")?.textContent).toBe("Esta semana");
  });
});

describe("Progreso.svelte - el mapa de teclas", () => {
  const bien = { intentos: 20, aciertos: 20, msTotal: 20 * 250 };
  function montar(teclas: [string, { intentos: number; aciertos: number; msTotal: number }][], props = {}): void {
    componente = mount(Progreso, {
      target: document.body,
      props: { sesiones: [sesionPrueba], lecciones: LESSONS, teclas: new Map(teclas), ...props },
    });
    flushSync();
  }
  const grupo = (code: string) => document.querySelector(`.mapa [data-code="${code}"]`)?.getAttribute("data-grupo") ?? null;
  const leyenda = () => [...document.querySelectorAll(".mapa li")].map((li) => li.textContent?.trim());

  it("solo conviene repasar lo que se falla: pocos intentos o ir despacio es estar en camino", () => {
    montar([
      ["KeyA", bien],
      ["KeyS", { intentos: 3, aciertos: 3, msTotal: 900 }],    // pocos intentos, todos bien
      ["KeyD", { intentos: 3, aciertos: 0, msTotal: 900 }],    // pocos para decir nada
      ["KeyF", { intentos: 30, aciertos: 30, msTotal: 60000 }], // lenta, sin un fallo
      ["KeyJ", { intentos: 10, aciertos: 6, msTotal: 8000 }],  // esta sí
    ]);
    expect(["KeyA", "KeyS", "KeyD", "KeyF", "KeyJ", "KeyK"].map(grupo))
      .toEqual(["soltura", "camino", "camino", "camino", "repasar", null]);
    expect(leyenda()).toEqual([
      "Te salen con soltura: 1. la A", "En camino: 3. la S, la D, la F", "Conviene repasar: 1. la J",
    ]);
  });

  it("cada grupo lleva su marca además del color, y el dibujo se resume en su nombre", () => {
    montar([["KeyA", bien], ["KeyS", { intentos: 3, aciertos: 3, msTotal: 900 }], ["KeyJ", { intentos: 10, aciertos: 6, msTotal: 8000 }]]);
    const marcas = ["KeyA", "KeyS", "KeyJ"].map((c) => document.querySelector(`.mapa [data-code="${c}"] .marca`)?.getAttribute("d"));
    expect(new Set(marcas).size).toBe(3);
    expect(document.querySelector(".mapa > svg")?.getAttribute("aria-label"))
      .toBe("Mapa del teclado. Te salen con soltura: 1. En camino: 1. Conviene repasar: 1.");
  });

  it("sin nada que repasar, el botón es seguir practicando", () => {
    const onIrAPracticar = vi.fn();
    montar([["KeyA", bien], ["KeyS", { intentos: 3, aciertos: 3, msTotal: 900 }]], { onIrAPracticar, onPracticarRefuerzo: () => {} });
    const principales = [...document.querySelectorAll<HTMLButtonElement>("button.primario")];
    expect(principales.map((b) => b.textContent)).toEqual(["Seguir practicando"]);
    principales[0].click();
    expect(onIrAPracticar).toHaveBeenCalledOnce();
  });

  it("vacío: el teclado sin colorear, una frase y un botón. Nada más", () => {
    montar([["KeyA", bien]], { sesiones: [], onIrAPracticar: () => {} });
    expect(document.querySelectorAll(".mapa [data-grupo]")).toHaveLength(0);
    expect(document.querySelector(".progreso")?.textContent?.trim().replace(/\s+/g, " "))
      .toMatch(/Aquí se irán encendiendo tus teclas\. Empezar a practicar$/);
    expect(document.querySelectorAll("button")).toHaveLength(1);
    expect(document.querySelector("details, table, dl, .aviso")).toBeNull();
  });

  it("el detalle empieza plegado y solo trae las lecciones practicadas", () => {
    montar([]);
    const detalle = document.querySelector("details")!;
    expect(detalle.open).toBe(false);
    expect(detalle.querySelector("summary")?.textContent).toBe("Ver el detalle");
    expect(detalle.querySelectorAll('[aria-label="Marca por lección"] tbody tr')).toHaveLength(1);
  });
});
