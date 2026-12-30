import caminoSvelte from "./components/Camino.svelte?raw";
import barraSvelte from "./components/BarraSuperior.svelte?raw";
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import panelSvelte from "./components/PanelSuperpuesto.svelte?raw";
import drillSvelte from "./components/Drill.svelte?raw";
import resultadoSvelte from "./components/ResultadoLeccion.svelte?raw";
import leccionCeroSvelte from "./components/LeccionCero.svelte?raw";
import keyboardSvelte from "./components/Keyboard.svelte?raw";
import leccionesPropiasSvelte from "./components/LeccionesPropias.svelte?raw";
import { DOMINADA, opacidadEtiqueta } from "./keyboard/dominio";

const tokensCss = readFileSync("src/styles/tokens.css", "utf8");

function sRGBtoLin(c: number): number {
  c = c / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function lumHex(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * sRGBtoLin(r) + 0.7152 * sRGBtoLin(g) + 0.0722 * sRGBtoLin(b);
}

function contrast(hex1: string, hex2: string): number {
  const l1 = lumHex(hex1);
  const l2 = lumHex(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function blend(fgHex: string, bgHex: string, alpha: number): string {
  const rFg = parseInt(fgHex.slice(1, 3), 16);
  const gFg = parseInt(fgHex.slice(3, 5), 16);
  const bFg = parseInt(fgHex.slice(5, 7), 16);
  const rBg = parseInt(bgHex.slice(1, 3), 16);
  const gBg = parseInt(bgHex.slice(3, 5), 16);
  const bBg = parseInt(bgHex.slice(5, 7), 16);

  const r = Math.round(alpha * rFg + (1 - alpha) * rBg);
  const g = Math.round(alpha * gFg + (1 - alpha) * gBg);
  const b = Math.round(alpha * bFg + (1 - alpha) * bBg);

  const toHex = (n: number) => n.toString(16).padStart(2, "0");
  return "#" + toHex(r) + toHex(g) + toHex(b);
}

/**
 * Valor de un token en el bloque de esa paleta y solo en él: buscar «el primero a partir
 * de ahí» medía en silencio el de otra. Al tono de juego le falta únicamente la muestra
 * del selector, que hereda de la paleta normal.
 */
function token(nombre: string, desde: string): string {
  const inicio = tokensCss.indexOf(desde);
  if (inicio < 0) throw new Error(`no encuentro la paleta ${desde}`);
  const llave = desde.startsWith("@media") ? tokensCss.indexOf("{", tokensCss.indexOf("{", inicio) + 1) : inicio;
  const bloque = tokensCss.slice(llave, tokensCss.indexOf("\n}", llave));
  const m = bloque.match(new RegExp(`${nombre}:\\s*(#[0-9a-fA-F]{6});`));
  if (m) return m[1];
  if (HEREDA[desde] && nombre.startsWith("--muestra-")) return token(nombre, HEREDA[desde]);
  throw new Error(`no encuentro ${nombre} en ${desde}`);
}

/** Dónde empieza cada paleta normal en tokens.css. */
const TEMAS = {
  claro: ":root {",
  "oscuro del sistema": "@media (prefers-color-scheme: dark)",
  "oscuro elegido": ':root[data-theme="dark"] {',
  "juego claro": ':root[data-tono="juego"] {',
  "juego oscuro del sistema": '@media (prefers-color-scheme: dark) {\n  :root[data-tono="juego"]',
  "juego oscuro elegido": ':root[data-tono="juego"][data-theme="dark"] {',
} as const;
const HEREDA: Record<string, string> = {
  [TEMAS["juego claro"]]: TEMAS.claro,
  [TEMAS["juego oscuro del sistema"]]: TEMAS["oscuro del sistema"],
  [TEMAS["juego oscuro elegido"]]: TEMAS["oscuro elegido"],
};

const DEDOS = [
  "--finger-l-pinky", "--finger-l-ring", "--finger-l-middle", "--finger-l-index",
  "--finger-r-index", "--finger-r-middle", "--finger-r-ring", "--finger-r-pinky",
  "--finger-thumb",
] as const;

describe("Accesibilidad visual (WCAG 2.2)", () => {
  // Se leen los valores del propio tokens.css: antes estaban copiados aquí y,
  // al cambiar la paleta, el test seguía midiendo los colores viejos.
  describe("Issue #12: Contraste de bordes de interfaz (>= 3:1, WCAG 1.4.11)", () => {
    for (const [tema, desde] of Object.entries(TEMAS)) {
      it(`${tema}: --border-strong tiene ratio >= 3:1 frente a --surface y --bg`, () => {
        const borde = token("--border-strong", desde);
        expect(contrast(borde, token("--surface", desde))).toBeGreaterThanOrEqual(3.0);
        expect(contrast(borde, token("--bg", desde))).toBeGreaterThanOrEqual(3.0);
      });
    }
  });

  describe("Issue #14: Etiquetas atenuadas del teclado (>= 4.5:1, WCAG 1.4.3)", () => {
    // La tecla puede pintarse sobre --surface o sobre --surface-sunken (las de
    // control): se exige en las dos.
    const FONDOS_TECLA = ["--surface", "--surface-sunken"];

    for (const [tema, desde] of Object.entries(TEMAS)) {
      it(`${tema}: la opacidad mínima de etiqueta atenuada no cae de 4.5:1`, () => {
        const fgTecla = token("--fg", desde);
        for (const fondo of FONDOS_TECLA) {
          const bgTecla = token(fondo, desde);
          for (let d = 0.5; d < DOMINADA; d += 0.01) {
            const opac = opacidadEtiqueta(d);
            const ratio = contrast(blend(fgTecla, bgTecla, opac), bgTecla);
            expect(ratio, `${fondo}, dominio ${d.toFixed(2)} con opac ${opac.toFixed(2)}`)
              .toBeGreaterThanOrEqual(4.5);
          }
        }
      });

      it(`${tema}: el punto de tecla aprendida cumple contraste >= 4.5:1 sobre la tecla`, () => {
        for (const fondo of FONDOS_TECLA) {
          expect(contrast(token("--fg-muted", desde), token(fondo, desde)), fondo)
            .toBeGreaterThanOrEqual(4.5);
        }
      });
    }
  });

  describe("Issue #17: Colores de dedo con contraste >= 3:1 (WCAG 1.4.11)", () => {
    for (const [tema, desde] of Object.entries(TEMAS)) {
      for (const nombre of DEDOS) {
        it(`${tema}: ${nombre} cumple contraste >= 3:1 frente a bg, surface y la tecla`, () => {
          const hex = token(nombre, desde);
          for (const fondo of ["--bg", "--surface", "--surface-sunken"]) {
            expect(contrast(hex, token(fondo, desde)), `${nombre} vs ${fondo}`)
              .toBeGreaterThanOrEqual(3.0);
          }
        });
      }
    }

    it("prefers-contrast: more alcanza también al oscuro", () => {
      const inicio = tokensCss.indexOf("@media (prefers-contrast: more)");
      expect(inicio).toBeGreaterThan(tokensCss.lastIndexOf(':root[data-theme="dark"] {', inicio));
      const selectores = tokensCss.slice(inicio, tokensCss.indexOf("--fg-muted", inicio));
      expect(selectores).toContain(':root:not([data-theme="light"])');
      expect(selectores).toContain(':root[data-theme="dark"]');
    });

    it("define los 5 alias de dedos y pulgar en tokens.css", () => {
      expect(tokensCss).toContain("--finger-pinky:");
      expect(tokensCss).toContain("--finger-ring:");
      expect(tokensCss).toContain("--finger-middle:");
      expect(tokensCss).toContain("--finger-index:");
      expect(tokensCss).toContain("--finger-thumb:");
    });
  });

  describe("Issue #18: Tamaño mínimo de controles interactivos (--target-min, WCAG 2.5.8)", () => {
    it("Drill.svelte: el botón .explica respeta --target-min", () => {
      expect(drillSvelte).toMatch(/\.explica\s*\{[^}]*min-height:\s*var\(--target-min\)/);
      expect(drillSvelte).toMatch(/\.explica\s*\{[^}]*min-width:\s*var\(--target-min\)/);
    });

    it("LeccionCero.svelte: el botón .enlace respeta --target-min", () => {
      expect(leccionCeroSvelte).toMatch(/\.enlace\s*\{[^}]*min-height:\s*var\(--target-min\)/);
      expect(leccionCeroSvelte).toMatch(/\.enlace\s*\{[^}]*min-width:\s*var\(--target-min\)/);
    });
  });

  describe("Issue #11: Accesibilidad de paneles y modales", () => {
    it("BarraSuperior: los botones de Progreso y Ajustes apuntan a aria-controls='panel-dialogo'", () => {
      expect(barraSvelte).toMatch(/<button[\s\S]*?aria-controls="panel-dialogo"[\s\S]*?>\s*<Icono nombre="progreso" \/>Progreso\s*<\/button>/);
      expect(barraSvelte).toMatch(/<button[\s\S]*?aria-controls="panel-dialogo"[\s\S]*?>\s*<Icono nombre="ajustes" \/>Ajustes\s*<\/button>/);
    });

    it("PanelSuperpuesto: el panel tiene id='panel-dialogo'", () => {
      expect(panelSvelte).toContain('id="panel-dialogo"');
    });

    it("ResultadoLeccion: el diálogo de resultado anuncia estado con aria-live y aria-describedby", () => {
      expect(resultadoSvelte).toContain('id="dialogo-resultado"');
      expect(resultadoSvelte).toContain('aria-live="polite"');
      expect(resultadoSvelte).toContain('aria-describedby="resultado-desc"');
    });

    it("ResultadoLeccion: el diálogo de resultado tiene una sola región viva", () => {
      const marcado = resultadoSvelte.slice(resultadoSvelte.indexOf("<dialog"), resultadoSvelte.indexOf("<style"));
      const regiones = marcado.match(/aria-live=|role="(status|alert|log)"/g) ?? [];
      expect(regiones).toHaveLength(1);
    });
  });

  describe("Issue #15: Animaciones reducidas y cursor", () => {
    it("Drill.svelte: cursor usa animation: blink y se desactiva con reduced motion", () => {
      expect(drillSvelte).toMatch(/\.ch\.current\s*\{[^}]*animation:\s*blink/);
      expect(drillSvelte).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)[\s\S]*?\.ch\.current\s*\{[^}]*animation:\s*none;[^}]*opacity:\s*1/);
      expect(drillSvelte).toMatch(/data-motion="reducido"[\s\S]*?\.ch\.current\s*\{[^}]*animation:\s*none;[^}]*opacity:\s*1/);
    });

    it("Drill.svelte: el parpadeo no toca la opacidad de la letra que toca", () => {
      // Con la celda a 0,62 la letra que hay que leer bajaba a unos 2,5:1.
      const blink = drillSvelte.match(/@keyframes\s+blink\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/)?.[1];
      expect(blink).toMatch(/border-bottom-color/);
      expect(blink).not.toMatch(/opacity|filter|(^|[\s;{])(color|background)/);
    });

    it("tokens.css: desactiva animación del cursor y resetea tokens con reduced motion y data-motion", () => {
      expect(tokensCss).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)[\s\S]*?\.ch\.current\s*\{[^}]*animation:\s*none;\s*opacity:\s*1;/);
      expect(tokensCss).toMatch(/:root\[data-motion="reducido"\]\s*\.ch\.current[\s\S]*?\{[^}]*animation:\s*none;\s*opacity:\s*1;/);
    });
  });

  describe("Issue #16: Texto accesible a lector de pantalla sin inundar pista", () => {
    it("Drill.svelte: el nombre del campo es corto y el texto va en aria-describedby", () => {
      // El nombre con la lección entera se repetía cada vez que volvía el foco.
      expect(drillSvelte).not.toMatch(/aria-label=\{`[^`]*\$\{target\}`\}/);
      expect(drillSvelte).toMatch(/aria-describedby="\{uid\}-texto"/);
    });

    it("Drill.svelte: elementos decorativos tienen aria-hidden='true'", () => {
      expect(drillSvelte).toMatch(/<div\s+class="hint"\s+aria-hidden="true">/);
      expect(drillSvelte).toMatch(/<div\s+class="teclado"\s+aria-hidden="true">/);
    });
  });
});

describe("lo que escribe el alumno no ensancha el panel «Tus lecciones»", () => {
  // Medido: una URL en «Qué se practica» dejaba «Borrar» a 2889 px en una ventana de 1280.
  it.each(["h3", ".note", ".confirmar p", ".aviso", ".error"])("%s puede partir cualquier palabra", (selector) => {
    const estilo = leccionesPropiasSvelte.slice(leccionesPropiasSvelte.indexOf("<style"));
    const regla = estilo.match(new RegExp(`(?:^|\\n)\\s*${selector.replace(".", "\\.")}\\s*\\{([^}]*)\\}`))?.[1];
    expect(regla).toContain("overflow-wrap: anywhere");
  });
});

describe("un título sin espacios no ensancha la lección", () => {
  // La validación admite un nombre de fichero como título. Sin esto, `.drill` crecía
  // hasta sacar el teclado por la derecha: medido, jsdom no maqueta, ver AGENTS.md.
  it.each([[".titulo", barraSvelte], [".focus", drillSvelte]])("%s puede partir cualquier palabra", (selector, fuente) => {
    const estilo = fuente.slice(fuente.indexOf("<style"));
    const regla = estilo.match(new RegExp(`(?:^|\\n)\\s*${selector.replace(".", "\\.")}\\s*\\{([^}]*)\\}`))?.[1];
    expect(regla).toContain("overflow-wrap: anywhere");
  });
});


describe("Tipografía para dislexia", () => {
  // Antes solo se nombraba OpenDyslexic sin incluirla, y en Linux el ajuste no
  // cambiaba nada. Estos tests fallan si la fuente vuelve a quedarse fuera.
  const caras = [...tokensCss.matchAll(/@font-face\s*\{[^}]*\}/g)].map((m) => m[0]);
  const urls = caras.flatMap((c) => [...c.matchAll(/url\("\.\.\/([^"]+)"\)/g)].map((m) => m[1]));

  it("declara OpenDyslexic con @font-face en normal y negrita", () => {
    const deOpenDyslexic = caras.filter((c) => c.includes('font-family: "OpenDyslexic"'));
    expect(deOpenDyslexic.map((c) => c.match(/font-weight:\s*(\d+)/)?.[1]).sort()).toEqual(["400", "700"]);
    expect(urls.length).toBeGreaterThanOrEqual(2);
  });

  it("los ficheros existen, son woff2 de verdad y llevan la licencia OFL al lado", () => {
    for (const url of urls) {
      const binario = readFileSync(`src/${url}`, "latin1");
      expect(binario.slice(0, 4), url).toBe("wOF2");
    }
    const licencia = readFileSync("src/assets/fonts/OFL.txt", "utf8");
    expect(licencia).toContain("SIL OPEN FONT LICENSE Version 1.1");
    expect(licencia).toContain("OpenDyslexic");
  });

  it("la pila para dislexia empieza por la fuente incluida y no por una que no existe en Linux", () => {
    const bloque = tokensCss.slice(tokensCss.indexOf(':root[data-font="dyslexic"]'));
    expect(bloque).toMatch(/--font-stack:\s*"OpenDyslexic"/);
    expect(bloque).toMatch(/--font-drill:\s*"OpenDyslexic"/);
    expect(tokensCss).not.toContain("Comic Sans");
    expect(tokensCss).not.toContain("OpenDyslexic Mono");
  });

  it("el teclado conserva la monoespaciada con la que está medida su geometría", () => {
    expect(keyboardSvelte).toMatch(/\.lbl\s*\{[^}]*font-family:\s*var\(--font-key\)/);
    const bloque = tokensCss.slice(tokensCss.indexOf(':root[data-font="dyslexic"]'));
    expect(bloque.slice(0, bloque.indexOf("}"))).not.toContain("--font-key");
  });

  it("compensa su ancho con un factor propio, sin size-adjust ni más aire entre letras", () => {
    const css = tokensCss.replace(/\/\*[\s\S]*?\*\//g, "");
    const bloque = css.slice(css.indexOf(':root[data-font="dyslexic"]'));
    expect(bloque.slice(0, bloque.indexOf("}"))).toMatch(/--factor-fuente:\s*0\.\d+;/);
    expect(css).not.toContain("size-adjust");
    expect(css).not.toContain("letter-spacing");
    // Un tamaño de texto que no pase por el factor se queda grande con esa letra.
    for (const [, nombre, valor] of css.matchAll(/(--text-[\w-]+):\s*([^;]+);/g)) {
      if (/^--text-(key-|rotulo)/.test(nombre)) continue;
      expect(valor, nombre).toMatch(/--escala-texto|--factor-fuente/);
    }
  });
});

describe("Tipografía Atkinson Hyperlegible, incluida con la app", () => {
  const caras = [...tokensCss.matchAll(/@font-face\s*\{[^}]*\}/g)].map((m) => m[0]);

  for (const familia of ["Atkinson Hyperlegible Next", "Atkinson Hyperlegible Mono"]) {
    it(`${familia}: normal, media y negrita, en woff2 de verdad y sin pedir nada a la red`, () => {
      const propias = caras.filter((c) => c.includes(`font-family: "${familia}"`));
      expect(propias.map((c) => c.match(/font-weight:\s*(\d+)/)?.[1]).sort()).toEqual(["400", "500", "700"]);
      for (const cara of propias) {
        const url = cara.match(/url\("\.\.\/([^"]+)"\)/)?.[1];
        expect(url, "cada cara apunta a un fichero del paquete").toMatch(/^assets\/fonts\/.+\.woff2$/);
        expect(readFileSync(`src/${url}`, "latin1").slice(0, 4), url).toBe("wOF2");
      }
      const licencia = readFileSync(`src/assets/fonts/OFL-${familia.replace(/ /g, "")}.txt`, "utf8");
      expect(licencia).toContain("SIL Open Font License, Version 1.1");
      expect(licencia).toContain(familia);
    });
  }

  it("ninguna fuente se carga de un servidor", () => {
    expect(tokensCss).not.toMatch(/url\(["']?https?:/);
    expect(tokensCss).not.toMatch(/@import/);
  });

  it("la interfaz va en Next y el texto de práctica y las teclas en Mono", () => {
    expect(tokensCss).toMatch(/--font-ui:\s*"Atkinson Hyperlegible Next",/);
    expect(tokensCss).toMatch(/--font-drill:\s*"Atkinson Hyperlegible Mono",/);
    expect(tokensCss).toMatch(/--font-key:\s*"Atkinson Hyperlegible Mono",/);
  });
});

/**
 * Pares de color de la dirección visual 1a. Cada par es uno que un componente
 * pinta de verdad (texto sobre fondo); si alguien retoca la paleta, se mide el
 * valor nuevo.
 */
describe("Paleta: texto sobre sus fondos (WCAG 1.4.3, 4,5:1)", () => {
  for (const [tema, desde] of Object.entries(TEMAS)) {
    const t = (nombre: string) => token(nombre, desde);
    const par = (texto: string, fondo: string) =>
      expect(contrast(t(texto), t(fondo)), `${tema}: ${texto} sobre ${fondo}`).toBeGreaterThanOrEqual(4.5);

    it(`${tema}: --on-finger se lee sobre CUALQUIER color de dedo`, () => {
      // La tecla siguiente y la teja de la pista ponen la letra encima del
      // color del dedo. La maqueta la ponía siempre en blanco, y en oscuro (o
      // con el amarillo del índice derecho en claro) no llegaba.
      for (const dedo of DEDOS) par("--on-finger", dedo);
    });

    it(`${tema}: el botón principal y el cursor del texto (--accent-fg sobre --accent)`, () => {
      par("--accent-fg", "--accent");
    });

    it(`${tema}: los enlaces y chips en acento (--accent-ink)`, () => {
      for (const fondo of ["--surface", "--bg", "--accent-soft"]) par("--accent-ink", fondo);
    });

    it(`${tema}: la insignia de récord (--on-celebracion sobre --celebracion)`, () => {
      par("--on-celebracion", "--celebracion");
      par("--fg", "--celebracion-soft");
    });

    it(`${tema}: el texto secundario sobre los tres fondos`, () => {
      for (const fondo of ["--surface", "--bg", "--surface-sunken"]) {
        par("--fg-muted", fondo);
        par("--fg", fondo);
      }
    });

    it(`${tema}: acierto, error y aviso sobre su fondo y sobre el papel`, () => {
      for (const estado of ["--ok", "--error", "--pending"]) {
        par(estado, `${estado}-bg`);
        par(estado, "--surface");
      }
    });

    it(`${tema}: lo que los paneles pintan encima de un fondo de estado`, () => {
      // La insignia de lección superada (✓ en papel sobre --ok), la fila «Estás
      // aquí» y el perfil activo (--fg sobre --accent-soft), la etiqueta de la
      // tarjeta de precisión (--fg sobre --ok-bg) y la cifra de una tecla que
      // pide refuerzo (--fg sobre --pending-bg).
      par("--surface", "--ok");
      for (const fondo of ["--accent-soft", "--ok-bg", "--pending-bg", "--error-bg"]) par("--fg", fondo);
    });

    it(`${tema}: el estado de una lección del camino, también con el ratón encima`, () => {
      // «Superada» en --ok y «Disponible» en --accent-ink. Con el ratón el fondo es el
      // hundido, donde --ok no llega: ahí «Superada» pasa a --fg.
      par("--ok", "--surface");
      par("--accent-ink", "--surface");
      par("--accent-ink", "--surface-sunken");
      par("--fg", "--surface-sunken");
      expect(caminoSvelte).toMatch(/\.superada:hover \.estado \{ color: var\(--fg\); \}/);
    });

    it(`${tema}: el contorno de controles llega a 3:1 (WCAG 1.4.11)`, () => {
      for (const fondo of ["--bg", "--surface", "--surface-sunken"]) {
        expect(contrast(t("--border-strong"), t(fondo))).toBeGreaterThanOrEqual(3);
      }
      // La tarjeta «Con celebración» del selector de tono se perfila con el color
      // de su muestra, no con --border-strong: también tiene que verse.
      for (const fondo of ["--bg", "--surface"]) {
        expect(contrast(t("--muestra-juego-chip"), t(fondo)), `--muestra-juego-chip sobre ${fondo}`)
          .toBeGreaterThanOrEqual(3);
      }
    });
  }
});

/**
 * Alto contraste propio. Se leen las paletas del propio tokens.css en vez de
 * copiarlas aquí: si alguien retoca un color, se mide el que de verdad se usa.
 */
describe("Alto contraste propio", () => {
  /** Declaraciones `--x: #rrggbb` del primer bloque con ese selector exacto. */
  function bloque(selector: string): Record<string, string> {
    const inicio = tokensCss.indexOf(selector + " {");
    expect(inicio, `falta el bloque ${selector}`).toBeGreaterThanOrEqual(0);
    const cuerpo = tokensCss.slice(inicio, tokensCss.indexOf("}", inicio));
    return Object.fromEntries(
      [...cuerpo.matchAll(/(--[a-z-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2].toLowerCase()]),
    );
  }

  const CLARO = [
    ':root[data-contrast="alto"]',
    ':root:not([data-contrast])',
  ];
  const OSCURO = [
    ':root[data-contrast="alto"]:not([data-theme="light"])',
    ':root[data-contrast="alto"][data-theme="dark"]',
    ':root:not([data-contrast]):not([data-theme="light"])',
    ':root:not([data-contrast])[data-theme="dark"]',
  ];

  it("se activa por preferencia y también con prefers-contrast: more", () => {
    expect(tokensCss).toMatch(/@media \(prefers-contrast: more\)/);
    expect(tokensCss).toContain(':root[data-contrast="alto"] {');
  });

  it("las copias de cada paleta dicen exactamente lo mismo", () => {
    for (const grupo of [CLARO, OSCURO]) {
      const [primera, ...resto] = grupo.map(bloque);
      expect(Object.keys(primera).length).toBeGreaterThan(20);
      for (const otra of resto) expect(otra).toEqual(primera);
    }
  });

  for (const [nombre, selector] of [["claro", CLARO[0]], ["oscuro", OSCURO[0]]] as const) {
    describe(`paleta ${nombre}`, () => {
      const t = bloque(selector);
      const fondos = ["--bg", "--surface", "--surface-sunken"] as const;

      it("el texto, también el atenuado, llega a 7:1 (AAA) sobre cualquier fondo", () => {
        for (const fondo of fondos) {
          expect(contrast(t["--fg"], t[fondo]), `--fg sobre ${fondo}`).toBeGreaterThanOrEqual(7);
          expect(contrast(t["--fg-muted"], t[fondo]), `--fg-muted sobre ${fondo}`).toBeGreaterThanOrEqual(7);
        }
      });

      it("los bordes se ven de sobra (muy por encima de 3:1)", () => {
        for (const fondo of fondos) {
          expect(contrast(t["--border"], t[fondo])).toBeGreaterThanOrEqual(7);
          expect(contrast(t["--border-strong"], t[fondo])).toBeGreaterThanOrEqual(7);
        }
      });

      it("el acento se lee como texto y como fondo de botón", () => {
        expect(contrast(t["--accent-fg"], t["--accent"])).toBeGreaterThanOrEqual(7);
        expect(contrast(t["--accent"], t["--bg"])).toBeGreaterThanOrEqual(7);
      });

      it("acierto, error y pendiente se leen sobre su fondo y sobre el general", () => {
        for (const estado of ["--ok", "--error", "--pending"]) {
          expect(contrast(t[estado], t[`${estado}-bg`]), estado).toBeGreaterThanOrEqual(7);
          expect(contrast(t[estado], t["--bg"]), estado).toBeGreaterThanOrEqual(7);
        }
      });

      it("los colores de dedo superan 3:1 frente al fondo y la tecla", () => {
        const dedos = Object.keys(t).filter((k) => k.startsWith("--finger-"));
        expect(dedos.length).toBe(9);
        for (const d of dedos) {
          expect(contrast(t[d], t["--bg"]), d).toBeGreaterThanOrEqual(3);
          expect(contrast(t[d], t["--surface-sunken"]), d).toBeGreaterThanOrEqual(3);
        }
      });

      it("los tokens nuevos de la paleta también se leen (on-finger, accent-ink, celebración)", () => {
        const dedos = Object.keys(t).filter((k) => k.startsWith("--finger-"));
        for (const d of dedos) {
          expect(contrast(t["--on-finger"], t[d]), `--on-finger sobre ${d}`).toBeGreaterThanOrEqual(4.5);
        }
        for (const fondo of [...fondos, "--accent-soft"]) {
          expect(contrast(t["--accent-ink"], t[fondo]), `--accent-ink sobre ${fondo}`).toBeGreaterThanOrEqual(7);
        }
        expect(contrast(t["--on-celebracion"], t["--celebracion"])).toBeGreaterThanOrEqual(7);
        expect(contrast(t["--fg"], t["--celebracion-soft"])).toBeGreaterThanOrEqual(7);
      });

      it("lo que los paneles pintan encima de un fondo de estado también se lee", () => {
        expect(contrast(t["--surface"], t["--ok"]), "--surface sobre --ok").toBeGreaterThanOrEqual(7);
        for (const fondo of ["--accent-soft", "--ok-bg", "--pending-bg", "--error-bg"]) {
          expect(contrast(t["--fg"], t[fondo]), `--fg sobre ${fondo}`).toBeGreaterThanOrEqual(7);
        }
      });

      it("el estado de una lección del camino también se lee con el ratón encima", () => {
        expect(contrast(t["--fg"], t["--surface-sunken"])).toBeGreaterThanOrEqual(7);
        expect(contrast(t["--accent-ink"], t["--surface-sunken"])).toBeGreaterThanOrEqual(7);
      });

      it("la letra atenuada de una tecla casi dominada sigue a 4,5:1 o más", () => {
        for (let d = 0.5; d < DOMINADA; d += 0.01) {
          const atenuado = blend(t["--fg"], t["--surface-sunken"], opacidadEtiqueta(d));
          expect(contrast(atenuado, t["--surface-sunken"])).toBeGreaterThanOrEqual(4.5);
        }
      });
    });
  }

  it("va después de la paleta normal y del tema elegido, para que no lo pisen", () => {
    // Con la misma especificidad gana el último, y el tono de juego sí trae paleta.
    const alto = tokensCss.indexOf(':root[data-contrast="alto"] {');
    expect(alto).toBeGreaterThan(tokensCss.indexOf(':root[data-theme="dark"] {'));
    expect(alto).toBeGreaterThan(tokensCss.indexOf("@media (prefers-color-scheme: dark)"));
    expect(alto).toBeGreaterThan(tokensCss.lastIndexOf(':root[data-tono="juego"]'));
    // Tampoco puede pesar más: `:root` y como mucho dos atributos, como las de alto contraste.
    for (const [, selector] of tokensCss.matchAll(/^\s*(:root\[data-tono="juego"\][^{]*)\{/gm)) {
      expect(selector.match(/\[/g)!.length, selector).toBeLessThanOrEqual(2);
    }
  });

  it("apaga el relieve y el tinte del tono de juego, por preferencia y por el sistema", () => {
    const css = tokensCss.slice(tokensCss.lastIndexOf(':root[data-tono="juego"]'));
    for (const t of ["--relieve-tarjeta: 0px", "--tinte-dedo: 0%", "--canto-dedo: 0%", "--fondo-cerrada: transparent"]) {
      expect(css.split(t).length - 1, t).toBe(2);
    }
  });
});

describe("Tono de juego: se ve distinto, no cambia nada de sitio", () => {
  const cuerpos = [...tokensCss.matchAll(/:root\[data-tono="juego"\][^{]*\{([^}]*)\}/g)]
    .map((m) => m[1].replace(/\/\*[\s\S]*?\*\//g, ""));

  it("solo trae colores, relieve y tinte: ni un tamaño, ni un margen, ni una fuente", () => {
    expect(cuerpos).toHaveLength(3);
    for (const cuerpo of cuerpos) {
      for (const [, nombre, valor] of cuerpo.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
        if (/^#[0-9a-f]{6}$/i.test(valor)) continue;
        expect(["--relieve-tecla", "--relieve-tarjeta", "--tinte-dedo", "--canto-dedo", "--fondo-cerrada"]).toContain(nombre);
      }
    }
  });

  it("las dos copias de la paleta oscura dicen lo mismo", () => {
    const limpio = (s: string) => s.split("\n").map((l) => l.trim()).filter(Boolean).join("\n");
    expect(limpio(cuerpos[1])).toBe(limpio(cuerpos[2]));
  });

  for (const tema of ["juego claro", "juego oscuro del sistema", "juego oscuro elegido"] as const) {
    const t = (n: string) => token(n, TEMAS[tema]);
    const tinte = Number(tokensCss.match(/--tinte-dedo: ([1-9]\d*)%/)![1]) / 100;

    it(`${tema}: todo lo que va sobre el papel teñido de cada dedo se sigue leyendo`, () => {
      for (const dedo of DEDOS) {
        const papel = blend(t(dedo), t("--surface"), tinte);
        for (const texto of ["--fg", "--fg-muted", "--ok", "--accent-ink"]) {
          expect(contrast(t(texto), papel), `${texto} sobre ${dedo}`).toBeGreaterThanOrEqual(4.5);
        }
        for (let d = 0.5; d < DOMINADA; d += 0.01) {
          expect(contrast(blend(t("--fg"), papel, opacidadEtiqueta(d)), papel), `atenuada sobre ${dedo}`)
            .toBeGreaterThanOrEqual(4.5);
        }
        for (const contorno of ["--border-strong", dedo]) {
          expect(contrast(t(contorno), papel), `${contorno} sobre ${dedo}`).toBeGreaterThanOrEqual(3);
        }
      }
    });
  }
});

describe("El contorno del texto mientras se escribe", () => {
  it("es más suave que el del foco, pero sigue a 3:1", () => {
    for (const [tema, desde] of Object.entries(TEMAS)) {
      for (const fondo of ["--bg", "--surface"]) {
        expect(contrast(token("--foco-suave", desde), token(fondo, desde)), `${tema}, ${fondo}`).toBeGreaterThanOrEqual(3);
      }
    }
    expect(drillSvelte).toMatch(/\.escribiendo \.text:has\(\.capture:focus-visible\) \{ outline: 2px solid var\(--foco-suave\)/);
  });
});
describe("Alto contraste propio: «Normal» apaga también el ajuste suave del sistema", () => {
  it("el bloque suave de prefers-contrast excluye data-contrast=normal", () => {
    const inicio = tokensCss.indexOf("@media (prefers-contrast: more)");
    const selectores = tokensCss.slice(inicio, tokensCss.indexOf("--fg-muted", inicio));
    expect(selectores.match(/:not\(\[data-contrast="normal"\]\)/g)).toHaveLength(3);
  });
});

describe("Contraste de controles y teclas (WCAG 1.4.11)", () => {
  for (const [tema, desde] of Object.entries(TEMAS)) {
    it(`${tema}: el contorno de controles y teclas llega a 3:1 con lo que tiene al lado`, () => {
      const borde = token("--border-strong", desde);
      // La tecla en reposo se rellena con --surface-sunken y está sobre --bg;
      // los controles se pintan sobre --surface o --bg.
      for (const fondo of ["--bg", "--surface", "--surface-sunken"]) {
        expect(contrast(borde, token(fondo, desde)), `${tema}: --border-strong vs ${fondo}`)
          .toBeGreaterThanOrEqual(3.0);
      }
    });
  }

  it("las teclas en reposo se perfilan con --border-strong y no con el borde decorativo", () => {
    expect(keyboardSvelte).toMatch(/'var\(--border-strong\)'\}/);
    expect(keyboardSvelte).not.toMatch(/'var\(--border\)'/);
  });

  it("la caja del texto de práctica usa el contorno de control", () => {
    expect(drillSvelte).toMatch(/\.text\s*\{[^}]*border:\s*1px solid var\(--border-strong\)/);
  });

  it("ningún botón, campo ni selector se perfila con el borde decorativo", () => {
    // Los globales de base.css ya usan --border-strong; esto vigila que un
    // componente no los redeclare con el tenue.
    const componentes = import.meta.glob("../**/*.svelte", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
    for (const [ruta, fuente] of Object.entries(componentes)) {
      const estilo = fuente.slice(fuente.indexOf("<style"));
      for (const m of estilo.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
        const [, selector, cuerpo] = m;
        if (!/border(-color)?:[^;]*var\(--border\)/.test(cuerpo)) continue;
        expect(selector.trim(), `${ruta}: ${selector.trim()}`).not.toMatch(/\b(button|select|input|textarea)\b|\.text\b/);
      }
    }
  });
});

describe("tokens.css y base.css se pueden compilar", () => {
  // vitest sustituye el CSS por una cadena vacía, así que una llave sin cerrar no
  // rompía ningún test: solo el `vite build`. Ya pasó una vez.
  it.each(["tokens.css", "base.css"])("%s abre y cierra las mismas llaves", (fichero) => {
    const css = readFileSync(`src/styles/${fichero}`, "utf8");
    const sinComentarios = css.replace(/\/\*[\s\S]*?\*\//g, "");
    expect(sinComentarios.split("{").length).toBe(sinComentarios.split("}").length);
  });

  it("los controles globales se perfilan con --border-strong, nunca con el decorativo", () => {
    const css = readFileSync("src/styles/base.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    expect(css).toMatch(/(?:^|\n)button\s*\{[^}]*border:\s*1px solid var\(--border-strong\)/);
    expect(css).toMatch(/input:not\([^{]*\{[^}]*border:\s*1px solid var\(--border-strong\)/);
    for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/border(-color)?:[^;]*var\(--border\)/.test(m[2])) continue;
      expect(m[1].trim()).not.toMatch(/\b(button|select|input|textarea)\b/);
    }
  });
});

describe("Alto contraste del sistema (forced-colors)", () => {
  const sinComentarios = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "");
  const bloqueForzado = (css: string) => {
    const i = css.lastIndexOf("@media (forced-colors: active)");
    expect(i).toBeGreaterThan(-1);
    return css.slice(i);
  };

  it("mapea a colores del sistema los tokens con los que pinta el SVG", () => {
    const bloque = bloqueForzado(sinComentarios(tokensCss));
    for (const token of ["--surface", "--surface-sunken", "--border-strong", "--fg", "--fg-muted", "--error", "--error-bg", "--scrim"]) {
      expect(bloque, token).toMatch(new RegExp(`${token}:\\s*Canvas(Text)?;`));
    }
  });

  it("en :root solo usa Canvas y CanvasText: un fondo Highlight dejaría el texto sin ver", () => {
    // El navegador respeta los colores del sistema que pone el autor y pinta una
    // placa de Canvas detrás del texto: un .primario en Highlight con texto
    // HighlightText quedaba con el texto invisible.
    const bloque = bloqueForzado(sinComentarios(tokensCss));
    const valores = [...bloque.matchAll(/--[\w-]+:\s*([^;]+);/g)].map((m) => m[1].trim());
    expect(valores.length).toBeGreaterThan(10);
    for (const v of valores) expect(["Canvas", "CanvasText", "none"]).toContain(v);
  });

  it("va al final de tokens.css y gana al tema oscuro y al alto contraste propio", () => {
    const css = sinComentarios(tokensCss);
    expect(css.lastIndexOf("@media (forced-colors: active)")).toBeGreaterThan(css.lastIndexOf('[data-contrast="alto"]'));
    expect(bloqueForzado(css)).toMatch(/:root:root:root\s*\{/);
  });

  it("el teclado pone Highlight a la tecla siguiente y apaga las barras de dedo", () => {
    const css = sinComentarios(keyboardSvelte);
    const bloque = css.slice(css.indexOf("@media (forced-colors: active)"));
    expect(bloque).toMatch(/\.keyboard\s*\{[^}]*--on-finger:\s*HighlightText/);
    for (const dedo of ["l-pinky", "l-ring", "l-middle", "l-index", "thumb", "r-index", "r-middle", "r-ring", "r-pinky"]) {
      expect(bloque, dedo).toMatch(new RegExp(`--finger-${dedo}:\\s*Highlight;`));
    }
    expect(bloque).toMatch(/\.dedo\s*\{\s*display:\s*none/);
    expect(keyboardSvelte).toMatch(/class="dedo"/);
  });
});
