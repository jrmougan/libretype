/**
 * Trazas de eventos de teclado reales, por plataforma.
 *
 * Esto no es documentación: son los datos con los que se prueba el motor. Cada
 * traza es la secuencia exacta de eventos del DOM al escribir una tilde, con el
 * valor del campo después de cada evento.
 *
 * Importan porque **el orden difiere entre motores** y no se puede reproducir
 * tecleando en una sola máquina. En macOS la composición precede al `keydown`
 * (WebKit #165004); en Linux es al revés. Un cambio en `engine.ts` que funcione
 * en tu Mac puede romper Linux sin que nada lo avise.
 *
 * El campo `origin` dice de dónde sale cada una y hay que respetarlo:
 *
 *   'captured'      copiada literalmente de la salida de spike-deadkeys/Driver.swift
 *                   ejecutándose contra WKWebView con layout Spanish - ISO.
 *                   Las de `linux-gtk-*`, de WebKitGTK 2.54.5 en Debian 13 con Xvfb,
 *                   `setxkbmap es` y xdotool, sin IBus.
 *   'reconstructed' construida a partir de una propiedad verificada (el orden
 *                   relativo de los eventos), no copiada. La de Linux salió del primer
 *                   arnés, y se tomó por artefacto lo que no lo era: el acento se borra,
 *                   la composición se cierra vacía y la vocal entra como texto normal.
 *
 * Para capturar trazas nuevas, ver spike-deadkeys/README y linux/README.md.
 */

export type TraceOrigin = 'captured' | 'reconstructed';

export type DomEventType =
  | 'keydown' | 'keyup'
  | 'compositionstart' | 'compositionupdate' | 'compositionend'
  | 'beforeinput' | 'input';

export interface TraceStep {
  type: DomEventType;
  key?: string;
  code?: string;
  data?: string | null;
  /** Valor del campo **después** de este evento, tal como lo vio el listener. */
  value: string;
}

export interface Trace {
  id: string;
  platform: string;
  origin: TraceOrigin;
  description: string;
  steps: TraceStep[];
  /** Texto confirmado al terminar la secuencia. */
  committed: string;
}

const k = (type: 'keydown' | 'keyup', key: string, code: string, value: string): TraceStep =>
  ({ type, key, code, value });

/**
 * macOS / WKWebView — `´` + `a` = `á`.
 *
 * Fíjate en el orden: los eventos de composición van **antes** del `keydown`
 * de la tecla del acento, y el `á` está confirmado (`compositionend`) antes de
 * que llegue el `keydown` de la `a`. El carácter llega antes que la tecla que
 * lo produjo.
 *
 * El valor pasa por `´` → `` → `á`: WebKit borra la composición y la reinserta.
 */
export const MACOS_ACUTE_A: Trace = {
  id: 'macos-acute-a',
  platform: 'macOS / WKWebView',
  origin: 'captured',
  description: '´ + a = á',
  committed: 'á',
  steps: [
    { type: 'compositionstart', data: '', value: '' },
    { type: 'compositionupdate', data: '´', value: '' },
    { type: 'beforeinput', data: '´', value: '' },
    { type: 'input', data: '´', value: '´' },
    k('keydown', 'Dead', 'Quote', '´'),
    k('keyup', 'Dead', 'Quote', '´'),
    { type: 'beforeinput', data: null, value: '´' },
    { type: 'input', data: null, value: '' },
    { type: 'beforeinput', data: 'á', value: '' },
    { type: 'input', data: 'á', value: 'á' },
    { type: 'compositionend', data: 'á', value: 'á' },
    k('keydown', 'a', 'KeyA', 'á'),
    k('keyup', 'a', 'KeyA', 'á'),
  ],
};

/**
 * macOS / WKWebView — `´` + `t`: no componen, así que salen los dos caracteres.
 *
 * Este es el caso que decidió el stack: se sospechaba que WebKit duplicaba el
 * acento y se comía la `t`. No ocurre. Ver spike-deadkeys/RESULTADOS.md.
 */
export const MACOS_ACUTE_CANCELLED: Trace = {
  id: 'macos-acute-cancelled',
  platform: 'macOS / WKWebView',
  origin: 'captured',
  description: '´ + t = ´t (acento cancelado)',
  committed: '´t',
  steps: [
    { type: 'compositionstart', data: '', value: '' },
    { type: 'compositionupdate', data: '´', value: '' },
    { type: 'beforeinput', data: '´', value: '' },
    { type: 'input', data: '´', value: '´' },
    k('keydown', 'Dead', 'Quote', '´'),
    k('keyup', 'Dead', 'Quote', '´'),
    { type: 'beforeinput', data: null, value: '´' },
    { type: 'input', data: null, value: '' },
    { type: 'beforeinput', data: '´', value: '' },
    { type: 'input', data: '´', value: '´' },
    { type: 'compositionend', data: '´', value: '´' },
    k('keydown', 't', 'KeyT', '´'),
    { type: 'beforeinput', data: 't', value: '´' },
    { type: 'input', data: 't', value: '´t' },
    k('keyup', 't', 'KeyT', '´t'),
  ],
};

/** macOS / WKWebView — `Mayús+´` + `u` = `ü`. Mismo patrón que la tilde. */
export const MACOS_DIAERESIS_U: Trace = {
  id: 'macos-diaeresis-u',
  platform: 'macOS / WKWebView',
  origin: 'captured',
  description: 'Mayús+´ + u = ü',
  committed: 'ü',
  steps: [
    { type: 'compositionstart', data: '', value: '' },
    { type: 'compositionupdate', data: '¨', value: '' },
    { type: 'beforeinput', data: '¨', value: '' },
    { type: 'input', data: '¨', value: '¨' },
    k('keydown', 'Dead', 'Quote', '¨'),
    k('keyup', 'Dead', 'Quote', '¨'),
    { type: 'beforeinput', data: null, value: '¨' },
    { type: 'input', data: null, value: '' },
    { type: 'beforeinput', data: 'ü', value: '' },
    { type: 'input', data: 'ü', value: 'ü' },
    { type: 'compositionend', data: 'ü', value: 'ü' },
    k('keydown', 'u', 'KeyU', 'ü'),
    k('keyup', 'u', 'KeyU', 'ü'),
  ],
};

/**
 * Linux/GTK y Chromium — `´` + `a` = `á`, con el **orden inverso** al de macOS:
 * el `keydown` llega antes que la composición, que es lo que dice la
 * especificación.
 *
 * RECONSTRUIDA. El orden relativo está verificado en
 * spike-deadkeys/linux/RESULTADOS-LINUX.md; los valores intermedios y los
 * `code` siguen el patrón de la traza de macOS. Sirve para lo que tiene que
 * servir: comprobar que el motor no depende del orden.
 */
export const LINUX_ACUTE_A: Trace = {
  id: 'linux-acute-a',
  platform: 'Linux / WebKitGTK (y Chromium)',
  origin: 'reconstructed',
  description: '´ + a = á, keydown antes de la composición',
  committed: 'á',
  steps: [
    k('keydown', 'Dead', 'Quote', ''),
    { type: 'compositionstart', data: '', value: '' },
    { type: 'compositionupdate', data: '´', value: '' },
    { type: 'beforeinput', data: '´', value: '' },
    { type: 'input', data: '´', value: '´' },
    k('keyup', 'Dead', 'Quote', '´'),
    k('keydown', 'a', 'KeyA', '´'),
    { type: 'beforeinput', data: 'á', value: '´' },
    { type: 'input', data: 'á', value: 'á' },
    { type: 'compositionend', data: 'á', value: 'á' },
    k('keyup', 'a', 'KeyA', 'á'),
  ],
};

/**
 * Linux / WebKitGTK de verdad — `´` + `a` = `á`. El `´` se borra, la composición se
 * cierra vacía y la `á` llega **fuera** de ella. Los `keydown` del método de entrada
 * vienen sin `code`; el `keyup`, con él.
 */
export const LINUX_GTK_ACUTE_A: Trace = {
  id: 'linux-gtk-acute-a',
  platform: 'Linux / WebKitGTK',
  origin: 'captured',
  description: '´ + a = á, con la vocal fuera de la composición',
  committed: 'á',
  steps: [
    k('keydown', 'Unidentified', 'Unidentified', ''),
    { type: 'compositionstart', data: '', value: '' },
    { type: 'compositionupdate', data: '´', value: '' },
    { type: 'beforeinput', data: '´', value: '' },
    { type: 'input', data: '´', value: '´' },
    k('keyup', 'Dead', 'Quote', '´'),
    k('keydown', 'Unidentified', 'Unidentified', '´'),
    { type: 'beforeinput', data: null, value: '´' },
    { type: 'input', data: null, value: '' },
    { type: 'compositionend', data: '', value: '' },
    k('keydown', 'Unidentified', 'Unidentified', ''),
    { type: 'beforeinput', data: 'á', value: '' },
    { type: 'input', data: 'á', value: 'á' },
    k('keyup', 'a', 'KeyA', 'á'),
  ],
};

/** Linux / WebKitGTK de verdad — `´` + `t`: los dos caracteres llegan de golpe. */
export const LINUX_GTK_ACUTE_CANCELLED: Trace = {
  id: 'linux-gtk-acute-cancelled',
  platform: 'Linux / WebKitGTK',
  origin: 'captured',
  description: '´ + t = ´t (acento cancelado)',
  committed: '´t',
  steps: [
    ...LINUX_GTK_ACUTE_A.steps.slice(0, 11),
    { type: 'beforeinput', data: '´t', value: '' },
    { type: 'input', data: '´t', value: '´t' },
    k('keyup', 't', 'KeyT', '´t'),
  ],
};

/** Escritura normal sin composición: la línea base. */
export const PLAIN_TYPING: Trace = {
  id: 'plain-typing',
  platform: 'cualquiera',
  origin: 'reconstructed',
  description: 'a, s (sin composición)',
  committed: 'as',
  steps: [
    k('keydown', 'a', 'KeyA', ''),
    { type: 'beforeinput', data: 'a', value: '' },
    { type: 'input', data: 'a', value: 'a' },
    k('keyup', 'a', 'KeyA', 'a'),
    k('keydown', 's', 'KeyS', 'a'),
    { type: 'beforeinput', data: 's', value: 'a' },
    { type: 'input', data: 's', value: 'as' },
    k('keyup', 's', 'KeyS', 'as'),
  ],
};

/**
 * Windows / WebView2 (Edge / Chromium) — `´` + `a` = `á`.
 *
 * RECONSTRUIDA. En Windows / WebView2 (Chromium), el manejo de teclado sigue
 * el estándar W3C UI Events y los mensajes WM_DEADCHAR del sistema:
 * 1. Al pulsar la tecla muerta (`Quote`), llega primero `keydown` (`Dead`),
 *    seguido de `compositionstart`, `compositionupdate` ('´'), `beforeinput`,
 *    `input` y `keyup`.
 * 2. Al pulsar la vocal (`KeyA`), llega primero `keydown` (`a`), seguido de
 *    `compositionupdate` ('á'), `beforeinput`, `input` ('á') y finalmente
 *    `compositionend` ('á').
 *
 * Esta traza verifica que el motor soporta la secuencia nativa de Chromium en
 * Windows, donde el keydown antecede a la composición y la confirmación final
 * concluye en compositionend.
 */
export const WINDOWS_ACUTE_A: Trace = {
  id: 'windows-acute-a',
  platform: 'Windows / WebView2 (Chromium)',
  origin: 'reconstructed',
  description: '´ + a = á en Windows/WebView2 (keydown antes de composición)',
  committed: 'á',
  steps: [
    k('keydown', 'Dead', 'Quote', ''),
    { type: 'compositionstart', data: '', value: '' },
    { type: 'compositionupdate', data: '´', value: '' },
    { type: 'beforeinput', data: '´', value: '' },
    { type: 'input', data: '´', value: '´' },
    k('keyup', 'Dead', 'Quote', '´'),
    k('keydown', 'a', 'KeyA', '´'),
    { type: 'compositionupdate', data: 'á', value: '´' },
    { type: 'beforeinput', data: 'á', value: '´' },
    { type: 'input', data: 'á', value: 'á' },
    { type: 'compositionend', data: 'á', value: 'á' },
    k('keyup', 'a', 'KeyA', 'á'),
  ],
};

/**
 * Windows / WebView2 — `´` + `t` = `´t` (acento cancelado con consonante).
 *
 * RECONSTRUIDA. Si tras una tecla muerta se pulsa una letra no combinable (t),
 * Windows/Chromium emite keydown ('t'), cierra la composición previa emitiendo
 * `compositionend` con el acento huérfano ('´') y a continuación inserta la 't'
 * ('´t').
 */
export const WINDOWS_ACUTE_CANCELLED: Trace = {
  id: 'windows-acute-cancelled',
  platform: 'Windows / WebView2 (Chromium)',
  origin: 'reconstructed',
  description: '´ + t = ´t en Windows/WebView2 (acento cancelado)',
  committed: '´t',
  steps: [
    k('keydown', 'Dead', 'Quote', ''),
    { type: 'compositionstart', data: '', value: '' },
    { type: 'compositionupdate', data: '´', value: '' },
    { type: 'beforeinput', data: '´', value: '' },
    { type: 'input', data: '´', value: '´' },
    k('keyup', 'Dead', 'Quote', '´'),
    k('keydown', 't', 'KeyT', '´'),
    { type: 'compositionend', data: '´', value: '´' },
    { type: 'beforeinput', data: 't', value: '´' },
    { type: 'input', data: 't', value: '´t' },
    k('keyup', 't', 'KeyT', '´t'),
  ],
};

/**
 * Windows / WebView2 — Mayús+´ + u = ü (diéresis).
 *
 * RECONSTRUIDA. La diéresis con Shift sigue el mismo ciclo de composición
 * precedido por el modificador Shift.
 */
export const WINDOWS_DIAERESIS_U: Trace = {
  id: 'windows-diaeresis-u',
  platform: 'Windows / WebView2 (Chromium)',
  origin: 'reconstructed',
  description: 'Mayús+´ + u = ü en Windows/WebView2',
  committed: 'ü',
  steps: [
    k('keydown', 'Shift', 'ShiftLeft', ''),
    k('keydown', 'Dead', 'Quote', ''),
    { type: 'compositionstart', data: '', value: '' },
    { type: 'compositionupdate', data: '¨', value: '' },
    { type: 'beforeinput', data: '¨', value: '' },
    { type: 'input', data: '¨', value: '¨' },
    k('keyup', 'Dead', 'Quote', '¨'),
    k('keyup', 'Shift', 'ShiftLeft', '¨'),
    k('keydown', 'u', 'KeyU', '¨'),
    { type: 'compositionupdate', data: 'ü', value: '¨' },
    { type: 'beforeinput', data: 'ü', value: '¨' },
    { type: 'input', data: 'ü', value: 'ü' },
    { type: 'compositionend', data: 'ü', value: 'ü' },
    k('keyup', 'u', 'KeyU', 'ü'),
  ],
};

/**
 * Windows / WebView2 — Pulsación directa sin composición ('de').
 *
 * RECONSTRUIDA. Comprueba la entrada directa estándar en Chromium/Windows
 * donde no intervienen eventos de composición.
 */
export const WINDOWS_PLAIN_TYPING: Trace = {
  id: 'windows-plain-typing',
  platform: 'Windows / WebView2 (Chromium)',
  origin: 'reconstructed',
  description: 'd, e (pulsación directa sin composición en Windows)',
  committed: 'de',
  steps: [
    k('keydown', 'd', 'KeyD', ''),
    { type: 'beforeinput', data: 'd', value: '' },
    { type: 'input', data: 'd', value: 'd' },
    k('keyup', 'd', 'KeyD', 'd'),
    k('keydown', 'e', 'KeyE', 'd'),
    { type: 'beforeinput', data: 'e', value: 'd' },
    { type: 'input', data: 'e', value: 'de' },
    k('keyup', 'e', 'KeyE', 'de'),
  ],
};

export const ALL_TRACES: Trace[] = [
  MACOS_ACUTE_A,
  MACOS_ACUTE_CANCELLED,
  MACOS_DIAERESIS_U,
  LINUX_ACUTE_A,
  LINUX_GTK_ACUTE_A,
  LINUX_GTK_ACUTE_CANCELLED,
  PLAIN_TYPING,
  WINDOWS_ACUTE_A,
  WINDOWS_ACUTE_CANCELLED,
  WINDOWS_DIAERESIS_U,
  WINDOWS_PLAIN_TYPING,
];

/**
 * Reproduce una traza sobre un campo real, imitando lo que hace el navegador:
 * el valor del campo ya está actualizado cuando se dispara cada evento.
 * `offset` antepone texto ya escrito, para probar composiciones a mitad de
 * palabra (que es donde aparecen de verdad: "pap" + "á").
 */
export function replay(
  el: HTMLTextAreaElement,
  trace: Trace,
  onStep?: (step: TraceStep) => void,
  offset = '',
): void {
  for (const step of trace.steps) {
    el.value = offset + step.value;

    let ev: Event;
    if (step.type === 'keydown' || step.type === 'keyup') {
      ev = new KeyboardEvent(step.type, {
        key: step.key, code: step.code, bubbles: true,
      });
    } else if (step.type.startsWith('composition')) {
      ev = new CompositionEvent(step.type, { data: step.data ?? '', bubbles: true });
    } else {
      ev = new InputEvent(step.type, { data: step.data, bubbles: true });
    }

    el.dispatchEvent(ev);
    onStep?.(step);
  }
}
