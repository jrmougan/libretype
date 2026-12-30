/**
 * Recorrido de medidas: abre todas las pantallas en varias ventanas, con la letra al
 * 100% y al 200% y con la tipografía para dislexia, y mide lo que jsdom no ve porque no
 * maqueta: qué se desplaza, qué se recorta, cuánto mide el teclado, qué botón se queda
 * pequeño y qué dice axe (WCAG 2.2 A y AA).
 *
 * Playwright no es una dependencia del proyecto, y no entra en CI: se instala aparte.
 *
 *     mkdir -p /tmp/medidas && cd /tmp/medidas
 *     npm init -y && npm i playwright @axe-core/playwright && npx playwright install chromium
 *
 * Y con la aplicación servida (`pnpm exec vite --port 5203 --strictPort`):
 *
 *     MODULOS=/tmp/medidas/node_modules node herramientas/recorrido.mjs /tmp/salida
 *
 * Opciones, detrás de la carpeta de salida:
 *
 *     --puerto 5203         dónde está servida
 *     --filtro 'exp'        solo lo que case con «variante/vista» (p. ej. '1024.*x2.*practica')
 *     --paleta              en vez de los tamaños, los dos tonos en claro, oscuro y alto contraste
 *     --sin-axe             solo medidas, que es mucho más rápido
 *     --motor webkit        otro motor de Playwright (hay que haberlo instalado)
 *
 * Deja una captura por vista y un `informe.json`. Por pantalla solo sale lo que está mal;
 * si algo lo está, termina con código 1. Lo que se tolera a propósito, en `SE_DESPLAZA`.
 */
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opcion = (nombre, porDefecto) => {
  const i = args.indexOf(`--${nombre}`);
  return i < 0 ? porDefecto : args[i + 1];
};
const salida = args[0];
if (!salida || salida.startsWith('--')) {
  console.error('Uso: MODULOS=<node_modules> node herramientas/recorrido.mjs <carpeta> [opciones]');
  process.exit(2);
}
const requerir = createRequire(join(process.env.MODULOS ?? join(process.cwd(), 'node_modules'), 'x.js'));
const playwright = requerir('playwright');
const axe = requerir('@axe-core/playwright');
const Axe = axe.default ?? axe;

const url = `http://localhost:${opcion('puerto', '5203')}`;
const filtro = new RegExp(opcion('filtro', '.'));
const conAxe = !args.includes('--sin-axe');
mkdirSync(salida, { recursive: true });

// --- Qué se abre ---------------------------------------------------------------

const VENTANAS = [[1280, 800], [1024, 640], [960, 600], [1920, 1080]];
const variantes = [];
if (args.includes('--paleta')) {
  for (const tono of ['sobrio', 'juego']) {
    for (const [nombre, prefs] of [
      ['claro', { tema: 'claro' }], ['oscuro', { tema: 'oscuro' }],
      ['alto', { tema: 'claro', contraste: 'alto' }], ['alto-oscuro', { tema: 'oscuro', contraste: 'alto' }],
    ]) variantes.push({ nombre: `${tono}-${nombre}`, w: 1280, h: 800, prefs: { tono, ...prefs } });
  }
} else {
  for (const [w, h] of VENTANAS) for (const escala of [1, 2]) for (const fuente of ['normal', 'dislexia']) {
    variantes.push({ nombre: `${w}x${h}-x${escala}-${fuente}`, w, h, prefs: { escala, fuente } });
  }
}

const IDS = [
  'reposo', 'vocales-1', 'nasales', 'vocales-2', 'tildes', 'oclusivas', 'consonantes', 'dificiles',
  'raras', 'mayusculas', 'puntuacion', 'numeros', 'un-dia', 'refranes', 'numeros-2', 'simbolos',
];
const sesiones = (ids) => ids.flatMap((leccion, i) => [90, 96].map((pct, k) => ({
  leccion, ppm: 14 + i + k * 2, pctAcierto: pct, aciertos: 120, escritos: 128, ms: 60000,
  terminadaEn: new Date(Date.now() - (40 - i * 2 - k) * 864e5).toISOString(),
})));
const hasta = (id) => sesiones(IDS.slice(0, IDS.indexOf(id)));
const PERFILES = ['Principal', 'Carmen', 'Leo'].map((alias, i) => ({
  id: i + 1, alias, creadoEn: '2026-01-01T00:00:00Z',
}));

const boton = (p, name) => p.getByRole('button', { name, exact: true });
const presentacion = async (p) => { await p.keyboard.press('Enter'); await p.waitForSelector('.presentacion'); };
/** Hasta el texto de la lección que toca, por donde iría una persona con prisa. */
const alTexto = async (p) => {
  await presentacion(p);
  await boton(p, 'Ir directamente al texto').click();
  await p.waitForSelector('.drill');
};
const textoDe = (p) => p.evaluate(() => {
  const c = document.querySelector('textarea.capture');
  return document.getElementById(c.getAttribute('aria-describedby')).textContent.replace(/^Texto: /, '');
});
const poner = async (p, valor) => {
  await p.evaluate((v) => {
    const c = document.querySelector('textarea.capture');
    c.value = v;
    c.dispatchEvent(new InputEvent('input', { bubbles: true }));
  }, valor);
  await p.waitForTimeout(40);
};
const ajustes = (seccion) => async (p) => {
  await boton(p, 'Ajustes').click();
  await p.getByRole('tab', { name: seccion }).click();
};
const modo = (id) => async (p) => { await p.click(`[data-modo="${id}"]`); await p.waitForTimeout(100); };

const vistas = {
  'primera-pantalla': { prefs: { tono: null }, sesiones: [] },
  perfiles: { extra: { 'libretype.perfiles': PERFILES } },
  ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`cero-${n}`, { sesiones: [], cero: { cero: null, paso: n - 1 } }])),
  inicio: {},
  'inicio-nuevo': { sesiones: [] },
  presentacion: { haz: presentacion },
  calentamiento: { haz: async (p) => { await presentacion(p); await p.keyboard.press('Enter'); await p.waitForSelector('.drill'); } },
  'practica-reposo': { sesiones: [], haz: alTexto, pistas: true },
  'practica-tildes': { haz: alTexto, pistas: true },
  'practica-mayusculas': { sesiones: hasta('mayusculas'), haz: alTexto, pistas: true },
  pausa: { haz: async (p) => { await alTexto(p); await poner(p, (await textoDe(p)).slice(0, 30)); await p.keyboard.press('Escape'); await p.waitForSelector('.pausa-cartel'); } },
  resultado: { haz: async (p) => {
    await alTexto(p);
    const t = await textoDe(p);
    await poner(p, t.slice(0, 60));
    await p.waitForTimeout(400);
    await poner(p, t);
    await p.waitForSelector('#dialogo-resultado');
  } },
  progreso: { haz: (p) => boton(p, 'Progreso').click() },
  'ajustes-ver': { haz: ajustes('Ver mejor') },
  'ajustes-practicar': { haz: ajustes('Practicar') },
  'ajustes-sonido': { haz: ajustes('Sonido y tono') },
  'ajustes-equipo': { haz: ajustes('Este equipo') },
  colocacion: { haz: (p) => p.getByRole('button', { name: /punto de partida/ }).click() },
  'texto-propio': { haz: modo('propio') },
  'practica-continua': { haz: modo('continua') },
  'tus-lecciones': { haz: modo('gestionar') },
};

/** Pantallas que se desplazan a propósito: se leen, no se teclea en ellas (AGENTS.md). */
const SE_DESPLAZA = /^(inicio|inicio-nuevo|primera-pantalla|perfiles|colocacion|texto-propio)$/;
/** Con esta ventana y esta letra la práctica no cabe entera, y está dicho en AGENTS.md. */
const NO_CABE = [/^960x600-x2/, /x640-x2.*\/practica-continua$/, /x640-x2-dislexia\/(presentacion|calentamiento)$/];

// --- Qué se mide ----------------------------------------------------------------

/** Se ejecuta en la página. */
function medir() {
  const r = {};
  const caja = (s) => document.querySelector(s)?.getBoundingClientRect() ?? null;
  const visible = (e) => {
    const b = e.getBoundingClientRect();
    return b.width > 1 && b.height > 1 && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  };
  const nombre = (e) => (e.innerText || e.id || e.type || e.className || '').trim().replace(/\s+/g, ' ').slice(0, 36);
  const dialogo = document.querySelector('dialog[open]');
  const raiz = dialogo ?? document;

  const escena = document.querySelector('.escena');
  r.sobra = dialogo ? 0 : escena.scrollHeight - escena.clientHeight;
  r.ancho = [...document.querySelectorAll('.app, .escena, dialog, .panel-cuerpo')]
    .filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.className);
  r.pequenos = [...raiz.querySelectorAll('button, select, input, a[href], summary, textarea:not(.capture, .captura)')]
    .filter((e) => visible(e) && !['checkbox', 'radio'].includes(e.type))
    .map((e) => [nombre(e), e.getBoundingClientRect()])
    .filter(([, b]) => b.height < 43.9 || b.width < 43.9)
    .map(([n, b]) => `«${n}» ${Math.round(b.width)}x${Math.round(b.height)}`);

  // Al 100%, nada que haya que leer por debajo de 16px. Los rótulos que acompañan a una
  // cifra o a una tecla (velocidad, el nombre del dedo) se quedan en 14. OpenDyslexic se
  // mide como se ve: su minúscula es más alta y tokens.css la encoge por eso.
  const factor = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--factor-fuente')) || 1;
  const ROTULO = '.metricas, .dedo, .cifra, kbd, .actualizacion small';
  const menudos = new Map();
  for (const e of raiz.querySelectorAll('p, li, dd, label, button, td, span, summary, strong, small, dt, th, h3')) {
    if (e.closest('[aria-hidden="true"], svg') || !visible(e) || e.classList.contains('sr-only')) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    const mono = getComputedStyle(e).fontFamily.includes('Mono');
    const px = parseFloat(getComputedStyle(e).fontSize) / (mono ? 1 : factor);
    if (px < (e.closest(ROTULO) ? 13.9 : 15.9)) menudos.set(`${e.tagName.toLowerCase()}.${e.className || '-'} ${px}px`, nombre(e));
  }
  r.menudos = [...menudos].map(([k, v]) => `${k} «${v}»`);

  const barra = caja('.barra');
  if (barra) r.barra = Math.round(barra.height);

  const svg = document.querySelector('.escena svg.keyboard');
  if (svg) {
    const b = svg.getBoundingClientRect();
    const v = svg.viewBox.baseVal;
    const alto = Math.min(b.height, (b.width * v.height) / v.width);
    r.teclado = { ancho: Math.round((alto * v.width) / v.height), alto: Math.round(alto) };
    const espacio = svg.querySelector('[data-code="Space"] .cap').getBoundingClientRect();
    r.espacioEntera = espacio.bottom <= innerHeight + 0.5;
  }

  const texto = document.querySelector('.drill .text');
  if (texto) {
    const filas = new Map();
    for (const ch of texto.querySelectorAll('.ch')) {
      const y = Math.round(ch.getBoundingClientRect().top);
      filas.set(y, (filas.get(y) ?? 0) + 1);
    }
    r.linea = Math.max(...filas.values());
    r.letra = parseFloat(getComputedStyle(texto).fontSize);
    const b = texto.getBoundingClientRect();
    const h = caja('.hint');
    r.bordes = { texto: [b.left, b.right].map(Math.round), pista: [h.left, h.right].map(Math.round) };
  }
  return r;
}

/** Pasa por todas las teclas distintas del texto, también tras uno y tres fallos. */
async function pistasRecortadas(p) {
  return p.evaluate(async () => {
    const c = document.querySelector('textarea.capture');
    const texto = document.getElementById(c.getAttribute('aria-describedby')).textContent.replace(/^Texto: /, '');
    const espera = () => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)));
    const poner = async (v) => { c.value = v; c.dispatchEvent(new InputEvent('input', { bubbles: true })); await espera(); };
    const malas = new Set();
    let minima = Infinity;
    const altos = new Set();
    const mirar = () => {
      const t = document.querySelector('.pista .titulo');
      if (c.value) altos.add(Math.round(document.querySelector('.drill .teclado').getBoundingClientRect().top));
      minima = Math.min(minima, parseFloat(getComputedStyle(t).fontSize));
      const caja = t.closest('.textos').getBoundingClientRect();
      const b = t.getBoundingClientRect();
      if (t.scrollWidth > t.clientWidth || b.right > caja.right + 1 || b.bottom > caja.bottom + 1) {
        malas.add(`${t.textContent} (${t.scrollWidth}>${t.clientWidth})`);
      }
    };
    const vistos = new Set();
    for (let i = 0; i < texto.length - 1; i++) {
      if (vistos.has(texto[i])) continue;
      vistos.add(texto[i]);
      const antes = texto.slice(0, i);
      await poner(antes); mirar();
      if (/[áéíóúüÁÉÍÓÚÜ]/.test(texto[i])) {
        c.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        await poner(`${antes}´`); mirar();
        c.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
        await poner(antes);
      }
      const mal = texto[i] === 'ç' ? 'º' : 'ç';
      await poner(antes + mal); mirar();
      await poner(antes + mal.repeat(4)); mirar();
    }
    await poner('');
    return { malas: [...malas], letraMinima: minima, posicionesDelTeclado: altos.size };
  });
}

// --- El recorrido -----------------------------------------------------------------

const navegador = await playwright[opcion('motor', 'chromium')].launch();
const informe = [];

/** Un contexto por trabajador: la caché del navegador ahorra la mitad del tiempo. */
async function una(contexto, v, nombreVista, vista) {
  const clave = `${v.nombre}/${nombreVista}`;
  const p = await contexto.newPage();
  await p.setViewportSize({ width: v.w, height: v.h });
  p.setDefaultTimeout(6000);
  const r = { vista: clave, errores: [] };
  p.on('pageerror', (e) => r.errores.push(e.message));
  p.on('console', (m) => { if (m.type() === 'error') r.errores.push(m.text()); });
  const datos = {
    'libretype.preferencias': { tono: 'sobrio', tema: 'claro', ...v.prefs, ...vista.prefs },
    'libretype.sesiones': vista.sesiones ?? hasta('tildes'),
    'libretype.recuerdos.1': vista.cero === undefined ? { cero: 'hecha' } : vista.cero,
    ...vista.extra,
  };
  await p.addInitScript((d) => {
    localStorage.clear();
    for (const [k, x] of Object.entries(d)) if (x) localStorage.setItem(k, JSON.stringify(x));
  }, datos);
  try {
    await p.goto(url);
    await p.waitForSelector('.escena > :not(.note)');
    await p.evaluate(() => document.fonts.ready);
    if (vista.haz) await vista.haz(p);
    await p.evaluate(() => document.fonts.ready);
    await p.evaluate(() => Promise.race([
      Promise.allSettled(document.getAnimations().filter((a) => a.effect.getTiming().iterations === 1).map((a) => a.finished)),
      new Promise((ok) => setTimeout(ok, 1500)),
    ]).then(() => new Promise((ok) => setTimeout(ok, 60))));
    await p.screenshot({ path: join(salida, `${v.nombre}--${nombreVista}.png`) });
    Object.assign(r, await p.evaluate(medir));
    if (vista.pistas) r.pistas = await pistasRecortadas(p);
    if (conAxe) {
      const a = await new Axe({ page: p }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
      r.axe = a.violations.map((x) => `${x.id} x${x.nodes.length}: ${x.nodes[0].target}`);
    }
  } catch (e) {
    r.fallo = e.message.split('\n')[0];
  }
  await p.close();

  const mal = [];
  if (r.fallo) mal.push(`FALLO ${r.fallo}`);
  if (r.errores.length) mal.push(`consola: ${r.errores[0]}`);
  if (r.sobra > 1 && !SE_DESPLAZA.test(nombreVista) && !NO_CABE.some((x) => x.test(clave))) mal.push(`se desplaza ${r.sobra}px`);
  if (r.ancho?.length) mal.push(`desborda a lo ancho: ${r.ancho}`);
  if (r.pequenos?.length) mal.push(`pequeños: ${r.pequenos.join(', ')}`);
  if (r.menudos?.length && v.prefs.escala !== 2) mal.push(`letra menuda: ${r.menudos.join(', ')}`);
  if (r.pistas?.malas.length) mal.push(`pista recortada: ${r.pistas.malas.join(' | ')}`);
  if (r.pistas?.posicionesDelTeclado > 1) mal.push('el teclado cambia de sitio al teclear');
  if (nombreVista.startsWith('practica') && r.espacioEntera === false && !NO_CABE.some((x) => x.test(clave))) mal.push('la fila del espacio no se ve entera');
  if (r.linea > 75) mal.push(`líneas de ${r.linea} caracteres`);
  if (r.axe?.length) mal.push(`axe: ${r.axe.join(' | ')}`);
  r.mal = mal;
  informe.push(r);
}

const tareas = variantes.flatMap((v) => Object.entries(vistas)
  .filter(([n]) => filtro.test(`${v.nombre}/${n}`)).map(([n, d]) => (contexto) => una(contexto, v, n, d)));
const total = tareas.length;
const inicio = Date.now();
await Promise.all(Array.from({ length: 6 }, async () => {
  const contexto = await navegador.newContext({ locale: 'es-ES' });
  while (tareas.length) await tareas.shift()(contexto);
  await contexto.close();
}));
await navegador.close();

informe.sort((a, b) => a.vista.localeCompare(b.vista));
writeFileSync(join(salida, 'informe.json'), JSON.stringify(informe, null, 1));
const malos = informe.filter((r) => r.mal.length > 0);
for (const r of malos) console.log(`${r.vista}: ${r.mal.join(' · ')}`);
console.log(`${total} vistas en ${Math.round((Date.now() - inicio) / 1000)} s; ${malos.length} con algo que mirar.`);
process.exitCode = malos.length > 0 ? 1 : 0;
