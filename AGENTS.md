# Instrucciones para agentes de código

Este archivo contiene las instrucciones compartidas para cualquier agente de
código que trabaje en este repositorio.

LibreType es un tutor de mecanografía multiplataforma para escritorio. Español
primero, muy visual, y accesible de niños a mayores. El código y los comentarios
están en español; mantenlo así.

## Comandos

Las versiones de Node, pnpm y Rust están fijadas en `mise.toml`, y CI usa esas
mismas. Con mise:

    mise install
    mise run setup     # pnpm install --frozen-lockfile
    mise run dev       # frontend en el navegador (localhost:5173)
    mise run tauri:dev # la app de escritorio completa
    mise run check     # lint + tests de frontend y Rust, como CI
    mise run lint      # svelte-check + tsc, cargo fmt --check, clippy -D warnings
    mise run test      # vitest con cobertura + cargo test
    mise run build     # bundle del frontend + cargo build --locked

`clippy`, `cargo test` y `cargo build` necesitan en Linux las dependencias del
sistema de Tauri (webkit2gtk 4.1 y compañía, ver `ci.yml`). Los scripts de pnpm
siguen siendo los de siempre:

    pnpm install
    pnpm dev           # frontend en el navegador (localhost:5173)
    pnpm tauri:dev     # la app de escritorio completa
    pnpm build         # bundle de producción
    pnpm tauri:build   # binario empaquetado
    pnpm check         # svelte-check + tsc; debe dar 0 errores
    pnpm test          # vitest sobre el motor y la tabla de teclado
    pnpm test:watch
    pnpm test:coverage # con informe y umbrales de cobertura

    cd src-tauri && cargo build    # solo el backend Rust

    # Repositorio apt, de punta a punta con un apt de verdad. Necesita Linux:
    bash empaquetado/apt/probar-repo.sh

Un solo test: `pnpm test -- -t "acento cancelado"` (por nombre) o
`pnpm test src/lib/keyboard/layouts.test.ts` (por fichero).

## Lo que decidió el stack (no re-litigar)

Se evaluaron Tauri, Electron y Flutter con un debate de agentes y **dos spikes
que se ejecutaron de verdad**, en `spike-deadkeys/`. Los resultados están en
`RESULTADOS.md` y `linux/RESULTADOS-LINUX.md`, y son la razón de varias
decisiones que de otro modo parecen arbitrarias.

Reproducir los spikes:

    cd spike-deadkeys
    swiftc -O Driver.swift -o driver && ./driver     # macOS: WKWebView vs NSTextView
    orb -m spike bash linux/run.sh                   # Linux: WebKitGTK vs GtkTextView

Cada uno compara el motor web contra el campo de texto **nativo** de esa
plataforma recibiendo los mismos eventos sintéticos. Si tocas el manejo de
teclado y quieres saber si algo es un bug tuyo o del motor, ese es el método:
comparar contra el nativo, no contra tus expectativas.

Hallazgos que restringen el diseño:

1. **El orden de los eventos difiere entre motores.** En macOS/WKWebView la
   composición precede al `keydown` (WebKit #165004); en Linux/WebKitGTK es al
   revés. En macOS el carácter `á` llega confirmado *antes* de que el DOM diga
   que se pulsó la `a`. Nada puede emparejar "carácter escrito" con "tecla que
   lo produjo" asumiendo un orden.

2. **El carácter esperado depende de la plataforma.** `´`+espacio da `´` en
   macOS y `'` en GTK; `´`+`´` da `´´` en macOS y `´` en GTK. **Nunca escribas
   una tabla de "esta pulsación produce este carácter"** — daría errores falsos
   en una plataforma u otra. Compara siempre contra lo que el sistema entrega.

3. `navigator.keyboard.getLayoutMap()` es solo de Chromium y no llegará a ser
   estándar. La distribución la elige el usuario; no intentes detectarla.

Sin validar todavía: la fidelidad de `.code` y el comportamiento con IBus en un
Linux de escritorio real (el spike corrió en contenedor, sin IBus). Instrucciones
en `spike-deadkeys/linux/README.md`.

## Arquitectura

`src/lib/keyboard/engine.ts` es el corazón. **Dos canales independientes**, que
es consecuencia directa del hallazgo 1:

- **Canal A, físico**: `keydown`/`keyup` → `code` → resalta tecla y dedo. Nunca
  espera a la composición. Usa `code` (posición física) y jamás `key`.
- **Canal B, caracteres**: lee el **valor del campo**, no acumula eventos. Es lo
  único que da igual el motor, el orden y el método de entrada.

El motor distingue `text` (lo que se ve, incluido un acento a medias) de
`committed` (lo confirmado). Durante una composición el campo ya muestra el `´`
pero ese carácter aún puede volverse `á`: **no cuenta como escrito y no debe
mover la posición de la lección**. Los sellos de tiempo van sobre `committed`.

`compositionend` fuerza el recálculo aunque el valor no haya cambiado, porque el
`input` con el texto final llega *antes* del `compositionend` y si no la lección
se queda clavada en la letra acentuada.

**El cursor espera** (`keyboard/avance.ts`). Ante un carácter equivocado la posición
no avanza: se anota el fallo y se sigue al acertar, sin obligar a borrar. Antes se
comparaba posición a posición, y una letra de más dejaba en rojo el resto de la
lección. Reglas:

- Es una función pura de `committed` frente al objetivo. **El valor del campo no se
  toca**: conserva también lo equivocado, y por eso Retroceso funciona solo.
- **Un fallo por posición y por intento**, y manda el primer intento: diez teclas mal
  son un fallo, y borrar y repetir ni suma aciertos ni los quita. Precisión =
  posiciones a la primera entre posiciones intentadas; `Stats.typed` son posiciones
  completadas y nunca pasa del total. La lección termina al acertar la última.
- `onTecla` avisa una vez por posición, con cada tecla del carácter y el carácter mismo;
  al corregir, nada.
- **Bloq Mayús** no es un fallo: se detecta con `getModifierState` y, de respaldo, con
  dos letras seguidas que solo difieren en la caja. Una sola queda en duda hasta la
  siguiente. Mientras está puesto se avisa y se señala su tecla.
- **La pausa no se resta de los sellos**: el tope de 2 s por hueco de `computeStats` ya
  la descuenta. Hacerlo dos veces regalaba récords.

**La selección del campo no se toca durante una composición** (`#ensureCursorAtEnd`). WebKitGTK
deja seleccionado el `´` provisional, y mover el cursor ahí lo confirma: el campo acababa en
`est´á`. Ninguna prueba en Chromium ni en jsdom lo ve; salió con el `.deb` en Xvfb,
`setxkbmap es` y xdotool. En ese motor la vocal llega **después** de cerrar la composición
(trazas `linux-gtk-*`).

Otras piezas:

- `pista.ts` — las frases de la pista, en un solo sitio para la vista (`PistaDedo`) y la
  región viva (`Drill`). La Mayús que se señala es solo la de la mano contraria a la
  letra, aunque al teclear valga cualquiera. Tras un fallo nombra la salida, no el
  error. La región viva son dos nodos que se turnan, o una frase repetida quedaría muda.
- `layouts.ts` — tabla ES-ISO con `code`, modificadores, dedo y fila de reposo,
  más `compose` (los acentos son dos pulsaciones). `buildIndex()` da el índice
  inverso carácter → pasos de tecla.
- `components/Drill.svelte` — captura en un `<textarea>` real fuera de pantalla
  pero **enfocable**: el texto tiene que pasar por el método de entrada del
  sistema. No lo cambies por un manejador global de `keydown`; sería justo el
  error que los spikes descartaron.
- `components/Keyboard.svelte` — SVG, no canvas (escala nítido al 200%, se
  estiliza con tokens, es inspeccionable).

El campo de captura es invisible, así que perder el foco no se notaba. `.aviso-foco`
lo enseña solo con CSS (`:has(.capture:not(:focus, :disabled))`): no toca el campo,
no ocupa sitio y deja pasar el clic a la etiqueta, que es quien devuelve el foco. Lleva
`z-index` porque WebKit pinta encima la caja del texto cuando se desplaza.

**El ratón devuelve el foco; nada más lo hace** (`alBajarRaton` y `alClicar`, en `App`).
Con la práctica activa, pulsar fuera de un control enfoca el campo; Tab y Mayús+Tab salen
de él y nadie lo recupera solo, o no se podría llegar a los demás controles. El segundo
clic de un doble clic no cuenta si cae en otro botón que el primero: pulsaba lo que
acababa de aparecer debajo. En el mismo botón sí, que es como se agranda la letra deprisa.

## Todo cabe en la ventana, sin scroll

No es una preferencia estética: el alumno necesita ver **a la vez** el texto, la
pista y el teclado. Si hay que desplazarse, se rompe justo la relación que
enseña a no mirarse las manos.

Cómo se sostiene:

- `.app` ocupa `100dvh` con `overflow: clip`, **no `hidden`**: una caja con
  `hidden` se sigue desplazando por programa, y enfocar un campo de captura fuera
  de vista movía la aplicación entera (al 200% la lección cero quedaba en blanco).
  La barra de arriba lleva Inicio, el título, dos cifras discretas y Pausar.
- **El teclado absorbe la diferencia**: es lo último de la rejilla y se lleva el
  espacio que sobra. El SVG escala solo, así que encoger no lo rompe.
- **Ajustes y progreso son paneles superpuestos**, no bloques en el flujo:
  abrirlos no puede mover el teclado de sitio.

**La práctica es una columna centrada** (`--ancho-practica` en `tokens.css`): el texto, la
pista y el teclado comparten bordes. A 1280 es todo el ancho; en ventanas grandes crece con
el alto, que es lo que le falta al teclado para llenarla, y se para antes de los 65
caracteres por línea. Lo que sobra se lo lleva la letra del ejercicio (`--letra-practica`).
La explicación de la lección va al lado de su botón y no en una fila propia: al plegarse con
la primera letra, el teclado no se mueve. Mientras se escribe, el contorno del foco pasa a
`--foco-suave`, que sigue midiendo 3:1.

Con la letra al 200% no cabe todo a tamaño completo, así que hay un **orden de
sacrificio explícito** y conviene respetarlo:

1. Se pliega la explicación de la lección (`espacioJusto`).
   La pista mide siempre 68px (por `--ui-scale`): ni un fallo ni una mayúscula pueden
   cambiarla de alto, porque saltaría el teclado.
   Con el mismo `espacioJusto`, la pista (`PistaDedo.svelte`) pliega la
   tarjeta de manos, encoge la teja y pasa a una sola línea de alto fijo: el
   título no se va nunca, y la descripción solo sigue si cabe a su lado. Las frases
   de esa línea son más cortas («d · corazón izquierdo») y, por debajo de 1180px, abrevian
   «der.» e «izq.». Si aun así no caben, bajan de cuerpo hasta los 16px (`--largo` son las
   letras de la frase): **el nombre del dedo no se recorta nunca**. Si la fila pudiera crecer, el teclado saltaría con cada tilde o mayúscula.
2. El texto se desplaza dentro de su caja (`max-height: 30vh`).
3. El teclado se encoge, **pero nunca por debajo de `min(34vh, 230px)`**: un
   teclado ilegible es peor que uno al que haya que desplazarse. Ese suelo se
   multiplica por `--ui-scale` y se topa con el ancho (`--suelo-teclado`): cuando
   manda el ancho el SVG ya no crece, y lo que pasara de ahí sería hueco vacío.
4. Si aún así no cabe, se desplaza `.escena`, y al empezar a teclear el texto sube
   a la vista una vez por intento. Desplazarse es malo; recortar contenido y que
   nadie lo encuentre es peor.

A partir del 140% (`espacioJusto`) hay **modo compacto** en la barra, la lección y
la lección cero: cada fila cuesta el doble, así que se aparta de la vista lo que se
repite (las etiquetas de métricas con unidad, la marca si hay aviso) sin sacarlo del
árbol de accesibilidad, y la barra es siempre una sola fila: si dependiera de lo que
cabe, pasar de 100% a 99% de precisión la cambiaría de altura a mitad de lección. Lo
que cede es el título, que parte en dos líneas y se recorta. Medido con Chromium y WebKit: la práctica cabe sin
desplazarse a 1280x800 y 1024x640, también al 200%. Con la barra extra de práctica
continua, a 1024x640 al 200% sobran 17px y actúa el paso 4.

Las pantallas de entrada (tono y «¿Quién practica?») también tienen modo compacto: la
pregunta del tamaño va al lado de sus botones y los nombres en tres columnas. La primera
dice qué es LibreType antes de pedir nada. Caben a
1280x800 al 200%; a 1024x640 al 200%, o con OpenDyslexic, se desplazan.

Los paneles miden en función de `--ui-scale`, como la letra; fijos, al 200% cabían
dos palabras por línea.

**Leer por delante.** La línea del cursor va siempre arriba de la caja del texto, no
solo cuando se sale: lo que queda debajo es lo que viene. Con la letra grande el
interlineado baja a 1,35 para que en el mismo alto quepa también la línea siguiente
(dos enteras a 1280x800 al 200%; en ventanas más bajas asoma). El suelo de la fila
del texto sigue siendo una línea: subirlo a dos le quita alto al teclado, y eso no
se decide sin medir las cuatro vistas.

Al tocar esta zona, pasar `herramientas/recorrido.mjs`: abre todas las pantallas a cuatro
tamaños, al 100% y al 200% y con OpenDyslexic, y dice qué se desplaza, qué se recorta, qué
botón es pequeño y qué ve axe. Con `--paleta` recorre los dos tonos en claro, oscuro y alto
contraste. Playwright no es dependencia ni entra en CI; el fichero dice cómo instalarlo.
Entero son unos dos minutos: con `--filtro` se pide solo lo que se ha tocado.

## Inicio, el camino y la barra

`components/Inicio.svelte` es a donde se llega al abrir y a donde se vuelve de todo.
Sustituye a un `<select>` de 22 opciones que servía para elegir, no para orientarse:
con dos lecciones superadas se reabría la segunda y nadie decía qué tocaba. **Esta
pantalla sí se desplaza**; la práctica no.

- **Un solo botón principal**, con lo que toca (`catalogo.queToca()`: la última lección
  si está abierta y sin superar; si no, la más avanzada disponible), y recibe el foco.
- `Camino.svelte` pinta las lecciones por etapas. Las cerradas **no van desactivadas**:
  se enfocan, se leen y al pulsarlas dicen qué falta. El estado va en icono y en texto.
- El avance se dice en lecciones. Ni rachas, ni puntos, ni velocidad, ni el umbral.
- El alias, con varios perfiles, se dice aquí y no en la barra.
- Los nombres de los modos salen de `lecciones/modos.ts`: el botón de Inicio y el título
  de la práctica tienen que ser el mismo.
- «Progreso» no está en la barra hasta que hay sesiones, y por eso Inicio lleva entonces
  un enlace para traer una copia, que abre Ajustes en «Este equipo» con el foco en el
  botón de importar.

**La barra de práctica** (`BarraSuperior.svelte`) solo lleva Inicio, el título (único, y
el `h1`), velocidad y precisión —una raya hasta 20 caracteres— y Pausar. Empezar de
nuevo, Ajustes y salir están en `TarjetaPausa.svelte`, sobre el texto y sin mover nada.
**Un intento con más de 20 caracteres no se tira sin preguntar**, tampoco al cambiar de
texto en el repaso o en el texto propio, y el foco va siempre a
lo que no pierde nada. El aviso de actualización no sale durante la práctica: reiniciar
se saltaría esa pregunta. Sigue al volver a Inicio.

Pedir y confirmar son dos botones: el de fuera (`salir`, `pedirOtroTexto`, `reiniciar`)
solo abre la pregunta, y solo contesta el de la tarjeta (`confirmar`). Cuando era el mismo,
un doble clic en «Inicio» preguntaba y se contestaba que sí.

`intento.svelte.ts` es el único sitio que descarta o guarda un intento. Cada forma de
salir llevaba su copia y alguna olvidaba quitar la pausa.

Lo que se recuerda de una persona y no es progreso (la lección cero y su último texto
propio) está en `recuerdos.ts`, por perfil y en localStorage. Se va con el perfil;
«Borrar progreso» se lleva el texto, pero no devuelve a nadie a la lección cero.

La escena va en un `<svelte:boundary>`: si no se puede pintar, sale `EscenaRota.svelte`
en lugar de una ventana en blanco.

## Tono y preferencias

`src/lib/preferencias.ts` y `src/lib/voz.ts`.

**Las preferencias se guardan siempre.** No es un extra: quien necesita el texto
al 200% o la tipografía para dislexia no puede tener que reconfigurarlo cada vez
que abre la aplicación. Van en localStorage y no en la base de datos porque son
de este equipo, no progreso del alumno. `normalizar()` acota y sanea lo que
venga de disco: un valor corrupto cae al de por defecto en vez de dejar la
interfaz en un estado imposible.

Además del tamaño, el tema, el tono y la tipografía, son preferencias: el contraste
(`auto` sigue al sistema, `normal` lo apaga aunque el sistema lo pida, `alto` usa la
paleta propia), el sonido (apagado; solo un `true` explícito lo enciende), ocultar
las métricas mientras se practica, la longitud de los textos generados
(`palabrasPorTexto()` es el único sitio del que un generador saca la cifra), el
recordatorio de pausa, el filtro de rebote por temblor (`keyboard/temblor.ts`,
apagado) y el último perfil que practicó en el equipo. El tamaño tiene además
valores fijos y los atajos Ctrl+, Ctrl− y Ctrl+0 (`tamano.ts`), que mueven
`--ui-scale` y no el zoom del motor, y se puede cambiar ya en la primera pantalla.

**Ajustes son cuatro secciones con pestañas** (`PanelAjustes.svelte`): «Ver mejor»,
«Practicar», «Sonido y tono» y «Este equipo».

- Una a la vista, y ninguna pasa de 1,5 pantallas a 1280x800: antes eran trece grupos
  seguidos. Las cuatro están montadas y se esconden con `hidden`, para no perder una
  copia a medio importar por mirar otra. Al lado se recorren con arriba y abajo; desde
  el 140% van encima, con izquierda y derecha.
- **Una línea de ayuda por ajuste**; el resto, en «Más información» (`<details>`).
- Lo automático se llama «Igual que el ordenador», no «Sistema».
- Las rutas de «teclas de rebote» salen solo para el sistema que diga el `userAgent`;
  sin reconocerlo, todas. La distribución es un texto mientras haya una sola.

**El tono** responde a un problema real de este público doble. La investigación
de usabilidad con personas mayores le llama *design disqualification*: la
sensación de quedarse fuera al ver una interfaz hecha para gente joven. Un tutor
lleno de premios le dice a un adulto que la app no es para él; uno gris no
engancha a un niño.

Reglas del tono, que no son negociables sin rehacer el razonamiento:

- **Cambia cómo se ve y cómo habla, nunca cuánto se ve.** El tamaño lo necesitan
  los dos y vive en `--ui-scale`, en sus propios ajustes. El de juego tiene paleta propia
  en `tokens.css` (`:root[data-tono="juego"]`), más canto en las teclas y las tarjetas del
  camino teñidas del dedo que se estrena: solo colores, relieve y tinte, y las cajas miden
  y están donde en el tranquilo. Hay test.
- **Se pregunta por preferencia, jamás por edad.** «¿Eres niño o mayor?» sería
  cometer justo el error que la pantalla evita. El selector enseña una muestra
  real de cada opción en vez de describirla.
- **Por defecto se usa el sobrio** mientras no haya elegido: es más fácil
  perdonar que una app te hable seria de más que al revés.
- Ninguna de las dos voces reprende al fallar. Hay test.
- **El objetivo de precisión nunca se muestra como número suelto.**
  `PCT_OBJETIVO` decide qué lecciones se desbloquean, pero enseñarlo aislado
  activa una meta de *rendimiento* («¿llego o no llego?») en vez de una de
  *maestría* («estoy mejorando»). En un público con ansiedad frente a la
  tecnología ese marco de amenaza pesa más que el beneficio pedagógico del
  umbral: es el *design disqualification* de más arriba, dicho con un número.
  Así que el umbral solo se comunica con las frases de `storage/objetivos.ts`,
  que llevan la cifra y el lenguaje que quita presión juntos —«a tu ritmo», «sin
  prisa», «sin velocidad mínima»—, y ninguna vista puede interpolar
  `PCT_OBJETIVO` por su cuenta. En la etiqueta corta de cada fila del panel no va
  número: ya está explicado en la nota de encima, y repetirlo fila a fila
  convertiría cada lección en un examen. Lo vigilan `objetivos.test.ts`, que
  recorre `src/` buscando quién interpola el umbral, y los tests de `App` y
  `Progreso` que recorren el DOM montado.

## Glosario

Una cosa, un nombre. Lo mismo se llamaba texto, tanda, tramo, sesión, intento o ejercicio
según la pantalla. En lo que lee la persona:

| Se dice | Qué es | No se dice |
|---|---|---|
| lección | cada paso del camino, y las que escribe la persona | ejercicio, nivel |
| práctica | cada vez que se hace algo | tanda, tramo, sesión, intento |
| superada | la lección terminada con buena precisión | aprobada, completada, desbloqueada |
| se abre al superar la anterior | lo que le falta a una cerrada | bloqueada, desbloquear |
| con soltura | la tecla que ya sale bien y a buen ritmo | dominada, sin mirar |
| repasar | volver sobre lo que ya se conoce | vocabulario acumulado, refuerzo |

«Texto» es solo lo que se teclea. En el código y en los identificadores guardados siguen
los nombres de siempre (`sesion`, `refuerzo`, `fluidez`): cambiarlos rompería el histórico.
Practicar unas teclas se titula igual que el botón que lleva allí («Practicar la E y la
J»), y la explicación no lo repite.

`glosario.test.ts` recorre el código sin comentarios buscando los términos retirados, y
mira además el marcado y las cadenas de todos los componentes, las dos voces, el resultado,
los objetivos, el informe, los avisos de las copias y los títulos y explicaciones de cada
forma de practicar. Un componente nuevo queda vigilado sin añadirlo a ninguna lista.

## El resultado

`src/lib/resultado.ts` decide qué se dice al acabar y qué se ofrece; `ResultadoLeccion.svelte`
solo lo pinta y `App` traduce cada botón a lo que hace. Es una función pura porque cada
pieza por su lado era correcta y juntas decían «0% de precisión» y «Lección superada».

- **Un caso, un mensaje principal y, como mucho, uno secundario**: el logro, las teclas que
  costaron o, si no hay nada de eso, la invitación a repasar. Una tecla no sale nunca en los dos (`Intento.balance` la quita), y con un solo
  fallo no se nombra.
- **Si ha costado algo que estrena la lección, eso va antes que el logro**, también en los
  cierres del alfabeto y del temario, y con su botón para practicarlo.
- Lo que costó se dice por su nombre (`nombreClave` de `fallos.ts`), y el botón y el título
  del refuerzo dicen lo mismo. Las mayúsculas y los signos no son «la tecla que más costó».
- «Lección superada» es solo de la primera vez. Repetida por debajo del objetivo, ni elogio
  ni reproche: ya la tiene superada. Sin superar, primero algo cierto y bueno; «Has acertado
  más que las otras veces», solo si es verdad.
- **Un récord necesita una marca anterior válida** (`esRecord`): el primer intento no lo es.
- El logro dice lo que se mide y lo que se verá en el teclado. La aplicación no sabe si
  alguien mira: «sin mirar» no se afirma aquí.
- El botón principal nombra a dónde va. Por debajo del objetivo es repetir, y **a partir del
  segundo intento seguido sin llegar**, un refuerzo corto con esas teclas. De
  un refuerzo se vuelve a donde se estaba (la lección, el modo o, desde Progreso, la que
  toca), y el botón lo dice (`volverA`).
- **Durante 700 ms, y mientras siga pulsada la última tecla, Espacio e Intro no hacen nada**:
  quien teclea va lanzado y cerraba el resultado sin verlo. El foco va primero al título y
  luego al principal. Hay un tope de 5 s por si el sistema se come el `keyup`.
- Los botones van fuera de lo que se desplaza: es lo único que no puede quedar escondido.
- La celebración (las teclas ganadas saltan, `--celebra-salto` y `--celebra-reparto`) dura
  menos de 1,2 s y no esconde nada mientras tanto. En los dos tonos hay lo mismo que leer.

**El descanso** (`descanso.svelte.ts`) se cuenta al practicar y se sugiere en el siguiente
resultado o en la tarjeta de pausa. Nunca sobre la práctica: tapaba la tecla que tocaba.

## Retirada de la ayuda visual

`src/lib/keyboard/dominio.ts`. El teclado en pantalla es una muleta: mirarlo
para encontrar la tecla es el hábito que hay que romper. Las teclas que el
alumno domina dejan de mostrar su letra y pasan a un punto — no se quedan
vacías, que parecería un fallo de dibujo.

Reglas que están ahí por algo y no son parámetros que tocar a ojo:

- **No se retira nada por debajo de 8 intentos.** Con tres aciertos no se sabe
  si domina la tecla o ha tenido suerte.
- **Ni por debajo del 90% de precisión**, por buena que sea la velocidad.
  Teclear rápido fallando no es dominar, ni aquí ni en las marcas.
- **La opacidad no baja gradualmente hasta un gris ilegible**: se mantiene por
  encima de 0,65 y luego desaparece del todo. Una letra por debajo de 0,65
  incumpliría el contraste (4,5:1) y parecería un error.
- Hay ajuste para dejarlas **siempre visibles**. Quien necesite la ayuda no
  puede perderla porque una heurística crea que ya no le hace falta.

El dominio se persiste al terminar cada lección, no en cada pulsación.

**Las teclas se cuentan en un solo sitio** (`teclasConSoltura()` de
`storage/comparacion.ts`), con el criterio con el que el teclado quita la letra:
Progreso, Ajustes y el informe dicen la misma cifra. Y se dice «con soltura», nunca
«sin mirar»: la aplicación sabe si se acierta y a qué ritmo, no dónde mira nadie.

`grupoDeTecla()` (`refuerzo.ts`) reparte las practicadas en tres: con soltura, en camino
y conviene repasar. **Repasar es solo para fallos de verdad**, con 8 intentos o más y por
debajo del 90%. Tener pocos intentos o ir despacio es estar en camino: marcar para
reforzar una tecla al 100% era reñir a quien empieza.

**El dominio mira lo reciente** (`VENTANA`): al llegar a dos ventanas de
intentos, intentos, aciertos y milisegundos se reescalan a una en la misma
proporción. Es una media que olvida sin tocar el esquema, que guarda enteros.
Así el niño que mejora no arrastra los fallos de la primera semana, y una tecla
dominada hace meses vuelve a enseñar su letra si hoy se falla.

`fallos.ts` lleva aparte la cuenta de lo fallado **en el intento en curso**, para
decir al terminar qué teclas costaron y ofrecer un refuerzo con ellas. El dominio es
una media de semanas; esto es solo el intento que acaba. Cuenta por **clave** (`claveDe`):
las letras por su tecla, las mayúsculas todas juntas, y cada signo y cada cifra por sí
mismos. Por tecla, quien fallaba las comillas leía «el 2». El dominio sigue por tecla.

**El refuerzo** (`refuerzo.ts`) solo usa lecciones **practicadas**: una abierta y sin hacer
aún no ha enseñado nada. Las letras se practican con palabras limpias, sin signo pegado; las
mayúsculas, los signos y las cifras, con frases enteras (las `frases` o, si no hay, las
oraciones del texto), porque un signo arrancado de su frase enseña a escribir mal. Si no hay
seis distintas se completa con el gesto del dedo («j7j», «¡ñ!») y va como `suelto`, que no
cuenta para el dominio. Lo comprueba un test para cada carácter en cada nivel.

Los intentos se atribuyen a la tecla del carácter **objetivo**, no al `keydown`:
los spikes demostraron que no se puede emparejar un carácter confirmado con la
tecla que lo produjo. Cuenta solo el primer intento de cada posición. **Las mayúsculas no cuentan para el
dominio**: fallar la Mayús no es no saber dónde está la letra, y Progreso mandaba repasar
letras que ya salían con soltura. En una vocal
con tilde cuentan las dos teclas —el acento y la vocal— con el mismo resultado; es una
aproximación deliberada.

## Lección cero

`src/lib/components/LeccionCero.svelte`, con el contenido en
`src/lib/leccion-cero.ts` para poder probarlo. **Una idea y una acción por pantalla**, en
ocho pasos: sentarse (dos), la fila de reposo, los relieves de la F y la J, el espacio,
«Si te equivocas», mirar la pantalla y el rato de cada día. El título es la frase corta que,
con el dibujo, basta por sí sola; el texto completo va debajo.

Cuatro cosas deliberadas que no hay que "optimizar":

- **No mide nada.** Ni velocidad ni puntuación, tampoco en «Si te equivocas», donde se
  falla a propósito para ver que el cursor espera. Aquí se coloca a la persona, no se la
  evalúa.
- **El texto es largo a propósito.** Al contrario que el tópico del onboarding,
  las personas mayores sí leen las instrucciones, y son buena parte del público. Si no
  cabe, se reparte en más pasos: no se recorta.
- **Se llega sola la primera vez**, y solo hasta terminarla o irse a Inicio, que cuenta
  como saltársela. Dejada a medias, se vuelve al mismo paso. Sigue accesible desde el
  camino, porque la investigación dice que hay que poder volver a las instrucciones, no
  solo verlas una vez. Al acabarla se vuelve a lo último abierto o, si ya está superado, a
  la lección que toca.
- **Mientras falte algo por pulsar, el botón de seguir se llama «Saltar esta
  comprobación»**: uno solo y en el mismo sitio, por si una tecla no responde. Las ocho de
  la fila de reposo se piden de una en una, pero valen en cualquier orden.

Teclado y foco:

- `esRespuesta()` deja pasar sin mensaje los modificadores, Tab, Esc y todo lo que lleve
  Ctrl, Alt o Meta. Mayús+Tab contestaba «Esa no es» y Ctrl y + no agrandaba la letra.
- Al cambiar de paso el foco va al campo o, si no hay, al título, sin desplazar y con el
  texto arriba. Con la comprobación hecha, Intro sigue.

Los dibujos son SVG propios, de línea y con tokens, y **decorativos**: lo que enseñan está
escrito al lado. `Postura.svelte` no tiene rasgos ni edad a propósito. `Manos.svelte` pone
las puntas a la distancia de dos teclas, y la lección cero las coloca sobre la fila de
reposo leyendo las medidas del teclado ya pintado, no copiándolas. Es también la tarjeta de
manos de la pista. En `forced-colors` lo señalado va en Highlight.

Cabe entero, también con la comprobación hecha, a 1280x800 (100% y 200%) y a 1024x640 al
100%. A 1024x640 al 200% se desplaza el texto, no el teclado: la caja se puede enfocar, y
«Sigue más abajo» está a la vista mientras quede algo. Con el foco en el campo la mueven
las flechas y las páginas. Al alargar una frase hay que volver a medir.

El suelo del teclado también vale aquí, y aquí lo que limita es el ancho: la
columna pide `min(34vh, 230px)` pasado a ancho con `--teclado-proporcion`, y por
debajo de 1120px se apila antes que dejar al texto en una columna de cuatro
palabras. Su alto es fijo: si dependiera del texto, saltaría al acertar. Quien vuelve a
repasar esta pantalla regresa a su lección, no a la primera, y sin perder `ultimaLeccion`.

## Las lecciones (no reordenar a ojo)

`src/lib/lecciones/cursos/espanol.ts`. El orden **no** es el tradicional (reposo, fila superior,
fila inferior). Ese viene de las academias de mecanografía en inglés. Este sale
de contar frecuencias sobre un corpus real: `investigacion/frecuencias.py`.

Lo que dicen los datos, y que no es intuitivo:

- **El 13% de las palabras que se escriben en español llevan tilde, diéresis
  o eñe**, y la tecla `´` se pulsa más que la `p`. Las tildes van en la lección
  5 de 16 (de las 9 que enseñan el alfabeto), no al final. No son un tema avanzado del español: son el español.
- **Con la fila de reposo entera solo se escribe el 5,5% de las palabras.**
  `asdfjklñ` contiene cuatro de las letras más raras (`f`, `j`, `k`, `ñ`) y
  solo dos de las cinco más usadas (`a` y `s`). Sigue siendo el ancla anatómica
  correcta —los relieves de la F y la J son lo que permite volver sin mirar—,
  pero hay que salir pronto o el alumno teclea sílabas sin sentido.
- **Comparar por lección engaña**: el temario tradicional parece rápido porque
  mete diez teclas de golpe. Por tecla aprendida, que es el esfuerzo real, con
  13 teclas da 17,6% frente al 28,1% de este orden.

Los textos son palabras reales ordenadas por frecuencia, generadas con
`investigacion/generar_lecciones.py` y revisadas a mano. Si añades o cambias una
lección, `lessons.test.ts` comprueba lo que importa: que no use teclas sin
enseñar, que practique las que estrena, que ninguna meta más de cinco de golpe
y que las tildes lleguen con las cinco vocales ya dadas.

Cada lección del alfabeto practica **todas** sus teclas nuevas (la k solo tiene
«ka» en la fila de reposo; no es un descuido), con 25 palabras o más y sin
repetir ninguna. `un-dia` y `refranes` son textos seguidos de consolidación y
estrenan `: ; " ( )`. Las dos últimas (`numeros-2`, `simbolos`) traen lo que
faltaba para una fecha, un teléfono, un precio o un correo (`- / @ € %`). **Una
lección nueva va siempre al final del curso**: el desbloqueo lo recorre en orden,
y una en medio volvería a cerrar a quien ya las superó todas las de detrás. Por
eso «Números» tampoco se partió en dos. Hay test.

**A partir del segundo intento el texto cambia** (`lecciones/generador.ts`): con
uno fijo, al tercer intento se recita de memoria. Mientras se estrena el alfabeto
salen palabras del vocabulario ya enseñado, con más peso para las teclas nuevas;
después, las `frases` de la lección, que pasan por las mismas garantías que su
texto. Una frase no se repite mientras quede otra sin usar: dos veces la misma parece un
error. Una lección sin frases y fuera del alfabeto conserva su texto. Es
determinista con la semilla, y el identificador de sesión no cambia.

El público incluye menores y el corpus son subtítulos, con tacos entre las
palabras frecuentes: `lecciones/contenido.test.ts` tiene una lista de exclusión
para lecciones, vocabulario y prosa, y vigila que toda pregunta o exclamación abra
y cierre.

`mayusculas` no lleva puntuación porque todavía no se ha enseñado, y por eso son
**listas de nombres propios, no oraciones**: pegadas y sin punto son español mal
escrito. `garantias.ts` lo exige a las `frases` de cualquier curso (acaban en signo o son
una lista de nombres). Sus 33 iniciales no caben en un texto de largo normal: las raras
se reparten entre los intentos, y la garantía es que salgan en el texto o en las frases.

El `focus` de una lección empieza por el gesto, en una frase llana; la frecuencia, si va,
es el remate. Una estadística no le dice a nadie qué hacer con los dedos.

### Las teclas se presentan antes de pedirlas

La primera vez que un perfil abre una lección del temario (tiene `nuevas` y ninguna
sesión) pasa por `etapaLeccion`, en `App.svelte`: `presentacion`, `calentamiento`,
`conocidas` y `texto`. Con una sesión guardada se entra directo al texto, y «Ver las
teclas» vuelve a la presentación. Si había texto a medias no se tira: se queda montado
debajo, y desde ahí no se ofrece el calentamiento, que sí lo perdería.

- `lecciones/tecnica.ts` **deduce** la frase de cada tecla de `layouts.ts` (dedo, tecla de
  reposo y hacia dónde se mueve). No escribas una tabla a mano: acabaría diciendo otra
  cosa que el teclado de al lado. Nunca más de cinco frases; con más teclas, se agrupan.
- `lecciones/calentamiento.ts` es puro y determinista, de unas 20-30 pulsaciones. **Nunca
  lleva un acento suelto** (hallazgo 2 de los spikes) y los signos dobles salen abriendo y
  cerrando.
- **El calentamiento no cuenta para nada**: ni sesión, ni dominio, ni «las que más
  costaron», ni cifras en la barra, ni resultado. Son sílabas, no destreza.
- Cada paso se hace con Intro y tiene su salida a la vista. Cabe sin desplazarse en las
  cuatro vistas; la más justa es «Puntuación» a 1024x640 al 200%, donde el teclado baja a
  176px. Si se alarga una frase, hay que volver a medir. Con OpenDyslexic, esa misma
  lección y a ese tamaño es la única que no cabe: el teclado tiene suelo, se desplaza la
  escena y los botones se quedan a la vista. Las frases van a 24px, o a 20 en una ventana
  baja, y el teclado no pasa de 68rem: aquí ilustra la frase.

### Cómo está montado el temario

`src/lib/lecciones/`, con los datos separados de la lógica:

- `cursos/` son **solo datos**. `cursos/index.ts` es la lista de cursos.
- `catalogo.ts` es el **punto único de consulta**: lección por id, siguiente,
  desbloqueo, alfabeto y vocabulario. Ningún módulo recorre un array de lecciones:
  con dos cursos, ese array ya no sería «el temario». `lessons.ts` queda como
  fachada por índice del curso principal solo para los tests de ese curso, y
  `catalogo.test.ts` impide importarla desde el código de la aplicación.
- `garantias.ts` son las propiedades que debe cumplir **cualquier** curso.
- `ids.ts` dice qué significa cada familia de identificadores.
- `ejercicio.ts` convierte lo que se practique en una sola forma, para que `App`
  tenga un solo `<Drill>`.

**Añadir una lección:** añade el objeto a su curso. Los identificadores no se
reordenan ni se renombran sin entrada en `equivalencias.ts`.

**Añadir un curso:** (con `etapas` si es largo: título y lección en la que empieza;
sin ellas, el camino lo muestra seguido) crea `cursos/mi-curso.ts` (con su `idioma`, que es lo que dice
la cifra de cobertura), ponlo en `cursos/index.ts`, y ya está: el camino lo pinta, el progreso le da filas y `catalogo.test.ts` lo
somete a `comprobarCurso()` sin escribir ningún test. Cada curso se desbloquea por
su cuenta y acumula su propio alfabeto, y el refuerzo solo pide palabras del curso
que se está siguiendo. Los identificadores de lección son únicos
entre cursos, porque es lo que guarda el histórico: el catálogo se niega a arrancar
si se repiten o si usan uno reservado.

### Otras formas de practicar

Todas entran por `lecciones/ejercicio.ts` como un tipo más de `Seleccion`, para que
`App` siga teniendo un solo `<Drill>`:

- **Fluidez** (`lecciones/fluidez.ts`): las palabras y bigramas más frecuentes del
  curso (datos del curso: `frecuentes`, `bigramas`). La meta es el ritmo propio —la
  mediana de las últimas veces con buena precisión—, nunca una cifra fija ni a costa de
  la precisión. No fija marca global: sus textos no se comparan con nada.
- **Repasar lo aprendido** (`catalogo.textoPractica`): palabras sueltas y, en cuanto las hay,
  dos o tres frases enteras entre ellas, que es donde se repasan los signos.
- Las dos llegan por defecto hasta la última lección ya hecha (`ultimaConocida`), no hasta
  la que toca, que aún no ha enseñado sus teclas. En el selector esa también está.
- **«Busca tu punto de partida»** (`lecciones/colocacion.ts`), la prueba de colocación
  para quien ya escribe algo. Se ofrece desde Inicio, nunca por edad.

Cómo funciona la prueba:

- **Son partes con texto escrito a mano** (`Curso.colocacion`), cinco en español. Cortar
  palabras de cada lección daba por superados «Números» con cinco cifras y «Mayúsculas»
  con cuatro letras. `garantias.ts` exige a cada parte que solo use lo enseñado y que
  toque **todo** lo que estrenan sus lecciones (de las mayúsculas, doce, entre las dos
  manos). Un curso sin partes tiene una por lección (`tramoDe`).
- **Al añadir una lección al final del curso hay que ampliar la última parte** (`hasta` y
  su texto): si no, la garantía falla.
- Superar una parte guarda **una sesión normal por cada lección que cubre y no estaba
  superada**; quien abre es el catálogo de siempre. Caracteres y tiempo se **reparten**
  (`repartirSesion`), y la velocidad y la precisión son las de la parte entera.
- Coste asumido: esas sesiones no se anuncian como récord, pero quedan como marca de su
  lección y cuentan para la mejor marca. Excluirlas pide una columna que diga de dónde
  viene cada fila; guardar velocidad cero sería mentir en el dato.
- **Una parte que cuesta no guarda nada.** Se puede repetir una vez; a la segunda se para
  y dice por qué lección seguir. «Parte 2 de 5» va en el título, porque la explicación se
  pliega con la letra grande. Ni cifras, ni umbral, ni qué se falló.
- El foco va al título de cada tarjeta, no al botón: quien teclea va lanzado.

### Lecciones personalizadas

`lecciones/personalizadas.ts` (modelo, validación y formato) y
`components/LeccionesPropias.svelte` (el panel). Son datos del alumno, así que van
en `almacen.ts`, **por perfil** como el progreso (migración v3, y v4 para el perfil),
con respaldo en localStorage, y **no** pasan por el catálogo. Eso no es un descuido: objetivos, repaso y dificultad solo
saben preguntar al catálogo, y por eso no pueden colarse ahí.

Decisiones que no hay que deshacer sin rehacer el razonamiento:

- **Los identificadores llevan el prefijo `propia:`** y nunca chocan con el temario.
  Un fichero importado con `"id": "reposo"` recibe uno nuevo.
- **No desbloquean nada** ni entran en objetivos, repaso o dificultad.
- **Su marca exige `PCT_MINIMO_PARA_RECORD`** como cualquier otra, pero **no fija la
  mejor marca global ni la del día**: una frase corta y repetida da una velocidad
  que no se compara con nada. Lo mismo vale para `texto-propio`.
- **No alimentan el dominio por tecla**, tampoco `texto-propio`. Ocho aciertos en
  «aaaa aaaa» retirarían la ayuda sin demostrar nada, y el error es asimétrico: una
  letra visible de más no perjudica a nadie, una retirada antes de tiempo sí. El
  coste asumido es que quien solo practique con textos propios no ve retirarse
  ninguna letra.
- **Borrar deja una lápida**: nombre sin texto, para que el panel de progreso pueda
  nombrar lo practicado. «Borrar progreso» se lleva las lápidas, **no** las lecciones
  vivas: son trabajo de alguien, no progreso.
- **Importar nunca pisa.** Mismo id con otro contenido entra aparte; mismo contenido
  se omite; una lápida con ese id resucita y recupera su histórico.
- **Restaurar una copia de seguridad** se queda con la versión más reciente de cada
  lección y no toca las que no vengan en la copia.
- **Editar conserva id e histórico**: es la misma lección. Para empezar de cero está
  duplicar.
- **Los acentos sueltos (`´`, `¨`…) no se aceptan**: es el hallazgo 2 de los spikes.
  Darían fallos falsos según la plataforma, así que `caracteresEscribibles()` los
  excluye aunque estén en la distribución.
- **El texto pegado se normaliza antes de validar** (`lecciones/texto.ts`): NFC,
  comillas y rayas tipográficas, caracteres invisibles. No es culpa de quien pega.
  El error dice qué carácter, en qué línea y en qué palabra, y no reprende.

**Ficheros:** `src/lib/ficheros.ts`. En Tauri, `<a download>` no es fiable porque
WebKitGTK y WKWebView no tienen gestor de descargas propio, así que el comando
`guardar_en_descargas` de `lib.rs` escribe en Descargas sin pisar nada y devuelve la
ruta para enseñarla. Solo admite un nombre plano `.json` o `.html` (el informe del
docente). Se descartó
`tauri-plugin-dialog` + `tauri-plugin-fs`: dos dependencias por lado y permisos más
amplios para poder elegir carpeta. Importar usa `<input type="file">`. La copia de
seguridad de Progreso va por la misma vía.

El formato de exportación es `{ formato: "libretype-lecciones", version: 1, creadoEn,
lecciones: [...] }`. Al cambiarlo, sube `VERSION_EXPORTACION`: una versión más nueva
que la que se entiende se rechaza con una frase, no se interpreta a medias.

## Compilación continua

`.github/workflows/`. Lo barato corre siempre (tipos, tests, backend y el spike
de dead keys, todo en Linux); los binarios de las tres plataformas se compilan
al integrar en master o a mano, y las Releases al empujar una etiqueta `v*`.

El job **spike-deadkeys** es el que más aporta: compara WebKitGTK contra un
`GtkTextView` nativo bajo Xvfb y **rompe el build si divergen**. Es la
comprobación de Linux que no se puede hacer desde un Mac. Si lo tocas, mantén
que `driver_linux.py` salga con código distinto de cero al divergir, o el job
pasará siempre.

Se compila en `ubuntu-22.04` a propósito: la versión de glibc que exige el
binario la fija la máquina donde se construye.

Los binarios van **sin firmar**. Añadir firma es meter secretos en
`release.yml`, no reescribirlo.

## Cómo llega y se actualiza

Dos caminos, y **la aplicación tiene que saber en cuál está**. El comando
`tipo_de_paquete` de `lib.rs` lee lo que el bundler estampó al empaquetar
(`bundle_type()`), no lo deduce del sistema operativo.

La razón es concreta: en un `.deb` o `.rpm`, el actualizador de Tauri intenta
`dpkg -i` / `rpm -U`. Como usuario normal falla por permisos, y si funcionara
sería peor —tocaría por detrás un fichero del que manda apt—. Así que
`detectarEntorno()` en `src/lib/actualizacion.ts` devuelve tres cosas, no dos,
y en `gestionado` la interfaz **no ofrece el botón**: dice quién se encarga.

`actualizacion.ts` no importa `@tauri-apps/*` en el cuerpo: recibe la API por
parámetro y la carga en diferido. Es lo que permite probarlo entero en jsdom y
lo que mantiene vivo `pnpm dev` en el navegador, igual que los dos backends de
`almacen.ts`.

Reglas que están ahí por algo:

- **Nunca instala ni reinicia sola.** Reiniciar a mitad de una lección tira el
  intento. Descargar es un clic; instalar y reiniciar, otro. Van juntos porque en Windows
  instalar ya cierra la aplicación (`downloadAndInstall` la cerraba al acabar la descarga).
- **Fallar al comprobar es silencioso**, salvo si alguien pulsó «Buscar
  actualizaciones» y está esperando respuesta. Sin red no puede aparecer un
  aviso que nadie pidió.
- **El aviso de la barra no añade altura.** Está medido a 1280 y 1024 de ancho, al
  100% y al 200%: por debajo de 1100px el detalle del `<small>` sale de la vista, y al
  200% también la marca, y le dejan el hueco; al 200% el `<small>` tampoco se ve, aunque
  sigue para el lector de pantalla. Si se le añade texto hay que volver a medirlo, porque el orden de
  sacrificio de la ventana no se negocia.
- **La comprobación es la única petición de red de la aplicación**, y por eso
  hay preferencia para apagarla (`buscarActualizaciones`). Viene activada
  porque este público no va a ir a mirar si hay versión nueva, pero la promesa
  de no hablar con ningún servidor es parte de lo que se ofrece: si se añade
  cualquier otra petición, hay que decirlo en el README y en Ajustes.

### Instalaciones gestionadas

`src/lib/politica.ts` y el comando `politica_del_sistema` de `lib.rs`. Quien
administra los equipos deja un JSON en una ruta del sistema que el usuario normal no
puede tocar (`/etc/libretype/politica.json` y sus equivalentes); la ruta es fija a
propósito, sin variable de entorno que cualquiera pudiera cambiar. Rust solo lee el
fichero; interpretarlo se hace en TypeScript para poder probarlo sin compilar.

- `actualizaciones: false` apaga el actualizador entero: `detectarEntorno()` devuelve
  `gestionado` con gestor `politica`.
- `perfilPorDefecto` abre con ese perfil, y lo crea si no existe.
- **Un fichero ilegible apaga las actualizaciones.** De las dos formas de
  equivocarse, no hablar con ningún servidor es la que no sorprende a nadie.

La guía para quien instala está en `docs/instalacion-gestionada.md`.

### El repositorio apt

`empaquetado/apt/`. Se **reconstruye entero** en cada publicación a partir de
los `.deb` de las Releases estables, y eso no es fuerza bruta: hace que el
repositorio sea siempre una función de lo que hay en GitHub. Ir añadiendo al
que ya está publicado es de donde salen los índices que anuncian ficheros
inexistentes.

- El nombre del paquete es **`libre-type`**, con guion. Lo decide Tauri
  partiendo el CamelCase del `productName` y no se puede cambiar sin renombrar
  la aplicación. `construir-repo.sh` lo **lee del `.deb`** en vez de escribirlo,
  para que no pueda quedarse desfasado.
- Un solo suite `stable`, no uno por nombre de distribución: el `.deb` depende
  de `libwebkit2gtk-4.1-0`, que está en Ubuntu 22.04+ y Debian 12+. Ese
  conjunto es todo lo que hay; partirlo daría a entender que se prueban por
  separado.
- Solo **amd64**. Si algún día se compila para arm64, hay que tocar
  `Architectures` en `construir-repo.sh` además del workflow.

`probar-repo.sh` lo ataca con un `apt` de verdad y **rompe el build si algo
falla**, en el mismo espíritu que el job de dead keys. Comprueba cuatro cosas,
y las dos últimas son las que importan: que un índice manipulado se rechace por
el hash, y que un `InRelease` manipulado se rechace por la firma. Sin ellas, un
repositorio con la firma puesta de adorno pasaría el resto en verde.

Dos trampas que ya se cayeron al escribirlo y que conviene no repetir:

1. **apt no vuelve a descargar el índice si el `InRelease` no ha cambiado.** Un
   test que manipula ficheros sin vaciar `/var/lib/apt/lists` no comprueba la
   cadena de confianza, comprueba que apt tiene caché.
2. **Un `sed` que no encaja no cambia nada y el test pasa en verde.** De ahí la
   función `manipular`, que verifica que el fichero cambió de verdad antes de
   preguntarle a apt.

Los `.deb` de la prueba son sintéticos a propósito: lo que se prueba es la
maquinaria del repositorio, no la compilación de la app. Meter el toolchain de
Rust y pnpm ahí convertiría un job de un minuto en uno de diez.

## Persistencia

**Progreso enseña cómo se avanza; las gestiones van en Ajustes → «Este equipo»**
(`DatosYPersonas.svelte`: personas, copias, borrado e informe). La primera vista de
Progreso —una frase, el mapa de teclas, tres cifras y un botón— cabe sin desplazarse a
1280x800; las tablas van plegadas y solo con lo practicado. La nota del objetivo va
encima de la tabla de lecciones.

El progreso vive en SQLite local (`tauri-plugin-sql`), en el directorio de datos
de la app. No hay cuentas ni servidor: con menores de por medio, lo que no se
recoge no hay que protegerlo.

`src/lib/storage/almacen.ts` tiene **dos backends** y eso no es sobreingeniería:
la app corre en `pnpm tauri:dev` (escritorio, SQLite) y en `pnpm dev`
(navegador, sin Tauri). Sin el respaldo de localStorage, desarrollar el frontend
en el navegador dejaría de funcionar. Si abrir SQLite falla, se cae al respaldo
en vez de tumbar la app.

La agregación (`storage/progreso.ts`) se hace en TypeScript, no en SQL, para que
se pueda probar sin base de datos. Los volúmenes son de una persona practicando.

Regla de producto que vive en el código: **solo cuentan para la marca los
intentos con 90% de acierto o más** (`PCT_MINIMO_PARA_RECORD`). Sin ese umbral
la app premiaría teclear rápido y mal, que es lo contrario de lo que enseña.

**Renombrar una lección rompe el histórico de quien ya tenía la app.** El
identificador es lo que guarda cada fila, así que al reordenar el temario las
sesiones de la v0.1.0 (`home`, `top`, `enye`…) dejaron de casar con nada:
contaban en los totales y no salían en ninguna fila. `storage/equivalencias.ts`
las traduce, y la línea que traza no es negociable: **solo se renombra lo que es
la misma lección con otro nombre.** Traducir `top` a alguna actual regalaría una
marca en teclas que nadie practicó, y `esRecord()` la daría por buena; lo que no
tiene equivalente honesto se marca retirado y el panel lo enseña aparte, con su
nombre de entonces. Al renombrar una lección, la entrada va en el mismo commit:
hay test que lo comprueba contra el catálogo.

Se traduce al agregar y no con un `UPDATE` en SQL porque el respaldo de
localStorage no tiene migraciones: en TypeScript se arreglan los dos backends
con el mismo código, y sin tocar lo que ya está escrito en disco.

Las lecciones personalizadas son datos del alumno y viven aquí también, en
`lecciones_propias` (migración v3). Los tests del almacén ejecutan las migraciones
reales de `lib.rs` contra un SQLite de verdad (`node:sqlite`, en
`storage/sqlite-de-prueba.ts`), también sobre datos de una instalación anterior.

**Perfiles** (migración v4). Un equipo de aula lo comparten varios alumnos: sesiones,
teclas y lecciones propias van por perfil; las preferencias no, que son del equipo.
El almacén trabaja sobre un perfil activo (`usarPerfil`). Reglas:

- Un perfil es **un alias, sin contraseña ni edad**. No son privados entre sí y la
  interfaz lo dice tal cual.
- Todo lo que había antes de los perfiles es del primero, «Principal», que **no se
  puede borrar**. En localStorage usa las claves de siempre, así no hay nada que mover.
- Al añadir a otra persona se pide el nombre de la primera si sigue en «Principal», que no
  es el de nadie: quien no se reconocía creaba otro y creía haber perdido lo suyo. Mientras
  no se cambie, «¿Quién practica?» dice quién es.
- Con más de un perfil se pregunta «¿Quién practica?» al abrir. **La barra no muestra
  el perfil activo**; lo dice el título del panel de progreso.
- La copia de seguridad es **del perfil activo** y lleva su alias. Al importarla entra
  en el perfil que esté activo, se llame como se llame.
- `prefs.ultimaLeccion` es del último perfil que practicó en el equipo: a otro no se
  le abre.

**Importar tiene dos modos.** «Sustituir» es restaurar una copia. «Combinar» junta la
de otro equipo con lo que hay, y es idempotente: las sesiones se reconocen por todos
sus campos y **de cada tecla se queda el estado con más intentos, sin sumar**. Sumar
duplicaría el dominio al importar dos veces lo mismo; quedarse corto es el lado
seguro, porque una letra visible de más no perjudica a nadie.

**El fichero se mira al elegirlo** (`resumirCopia`), antes de preguntar nada: si no vale
se dice, y si vale se enseña de quién es, cuántas sesiones trae y de cuándo. «Combinar»
es la primaria porque no pierde nada. Un fichero vacío también es una respuesta: no
compruebes el contenido por la veracidad de la cadena.

**Borrar deja a la persona en el panel**, con el resultado en una región de estado y el
foco en el título; si el almacén rechaza, se dice y no se afirma lo contrario. En estas
preguntas Escape cancela solo la pregunta (`preventDefault` en la ventana, o el
`<dialog>` se cerraría también).

**El respaldo se traspasa.** En el escritorio localStorage solo es respaldo, así que
si SQLite vuelve a abrir y ahí hay algo, es práctica hecha durante un fallo:
`traspasarRespaldo()` la combina en SQLite, perfil a perfil, y solo entonces vacía el
respaldo. Con SQLite caído no se pregunta por el perfil ni se gestionan: se sigue con
el último usado.

**Antes de una migración nueva se copia la base de datos** a
`libretype-antes-de-esquema-N.db` (`copiar_antes_de_migrar` en `lib.rs`). Las
migraciones las aplica el plugin al cargar la base de datos desde la interfaz, que es
después de `setup`; una copia que ya existe no se pisa.

**El informe del docente** (`storage/informe.ts`) junta varias copias sin servidor.
La tabla va por orden alfabético, no se puede ordenar y no lleva velocidad: no hay
clasificaciones. Las lecciones propias cuentan como práctica, pero ni superan nada ni
entran en las medias.

Restaurar una copia en SQLite **no usa `BEGIN`**: `tauri-plugin-sql` reparte cada
llamada por un pool y nada asegura que el `COMMIT` llegue a la misma conexión. Cada
tabla se escribe en una sola sentencia desde JSON (`json_each`), que sí es atómica, y
lo antiguo se borra lo último.

El esquema está en `src-tauri/src/lib.rs` como migración versionada. Al cambiarlo
hay que añadir una migración nueva, no editar la que ya se aplicó.

## Accesibilidad

No es una capa final: es el motivo de que exista `src/styles/tokens.css`. Todo
color, tamaño y duración sale de ahí. **Un valor hardcodeado en un componente
rompe silenciosamente** el escalado de texto, el alto contraste o el movimiento
reducido en ese punto.

Reglas que aplican a cualquier UI nueva:

- Los controles son globales en `src/styles/base.css` y no se redeclaran en cada
  componente: los campos, `button` (secundario), `.primario`, `.suave`, `.enlace`,
  `.peligro`, `button:disabled`, el grupo segmentado `.group` (la opción elegida
  lleva papel, contorno, negrita y «✓») y las piezas `.chip`, `.superficie` y
  `.antetitulo`. Una copia local se quedó con un borde de 1,4:1 y otra perdía el
  `:hover`. Un componente que necesite otra cosa añade solo la diferencia. Los
  campos de captura están excluidos a propósito: su caja de 1px es parte de cómo
  funcionan.
- La dirección visual (PR #58) es la misma en todas las vistas: paneles y diálogos
  con `--radius-panel` sobre el velo `--scrim`, que pinta el propio `<dialog>` y no
  `::backdrop`; tarjetas con `--radius-card`; cifras en tarjetas hundidas
  (`--surface-sunken`), y las pantallas de entrada como tarjeta centrada. Un par de
  color nuevo (texto sobre fondo) se añade a `accesibilidad.test.ts`, que lo mide en
  las paletas de los dos tonos y en las de alto contraste.
- Si el botón pulsado desaparece (pedir confirmación, cancelar, borrar), hay que
  decir adónde va el foco; si no, se va al documento. Al pedir confirmación, a la
  salida segura.
- Lo que el usuario ha escrito no se pierde por un Escape: `intentarCerrar()` de
  «Tus lecciones» pregunta antes. La validación en vivo no regaña a quien aún
  escribe: lo que falta se dice al salir del campo; lo que no se arregla escribiendo
  más (una letra imposible, pasarse del límite), al momento.

- `--border` es para separadores y tarjetas que no se pulsan; el contorno de
  cualquier control o tecla va con `--border-strong`, que es el que llega a 3:1.
- El alto contraste propio (`data-contrast="alto"`, o `prefers-contrast: more` con la
  preferencia en «Igual que el ordenador») va al final de `tokens.css` para ganarle al tono de juego.
  Los bloques del tono van antes y no pueden llevar más de dos atributos en el selector.
  Sus paletas se miden en `accesibilidad.test.ts` leyéndolas del propio fichero.
- `forced-colors` (el alto contraste de Windows) va al final de `tokens.css` y en
  `:root` solo pone Canvas y CanvasText: el navegador respeta los colores del sistema
  que pone el autor y pinta una placa de Canvas detrás del texto, así que un fondo
  Highlight en el HTML deja el texto invisible. Highlight va dentro del SVG (teclado,
  gráfica) o con `forced-color-adjust: none`. Hay test.
- OpenDyslexic va incluida (`src/assets/fonts/`, OFL). El teclado en pantalla se
  queda en la monoespaciada (`--font-key`): su geometría está medida con ella. Ocupa casi
  el doble que la otra, y lo compensa `--factor-fuente`, no `size-adjust`, que falta en
  WebKit antiguos: **un tamaño de texto nuevo sale de un `--text-*`**, porque un
  `calc(1rem * var(--ui-scale))` suelto se salta el factor.
- vitest sustituye el CSS por una cadena vacía: un error de sintaxis en `tokens.css`
  solo lo ve `pnpm build`.
- Ningún estado se comunica solo por color. El error lleva fondo, subrayado
  doble y color; la tecla objetivo lleva triángulo además del contorno.
- Todo tamaño de texto se deriva de `--ui-scale` (100–200%). Al 100% nada que haya que leer
  baja de 16px (`--text-sm`); de 14 (`--text-xs`), solo los rótulos que acompañan a una
  cifra o a una tecla.
- Objetivo de pulsación mínimo `--target-min` (48px; WCAG 2.2 AA pide 24, y 44 en AAA).
- Recorrer una lista con el teclado no puede cambiar de contexto (WCAG 3.2.2): un
  `<select>` cuya elección abandona el intento va en `SelectConfirmado`, donde las
  flechas con la lista cerrada solo marcan e Intro confirma.
- El bucle de práctica es visual y motor, así que el lector de pantalla importa
  sobre todo en el *chrome* (menús, ajustes, progreso) y el feedback de audio es
  más portante aquí que en una app normal.
- Lo que se cumple y lo que no está en `docs/accesibilidad.md`, enlazado desde Ajustes: si un
  cambio lo altera, se corrige allí. En el escritorio un enlace no abre el navegador, así que
  «Acerca de» enseña la dirección y la copia.
- EN 301 549 (España: RD 1112/2018) aplica a software de escritorio, no solo a
  web. Si esto lo adopta un colegio público, obliga a operabilidad completa por
  teclado y a un árbol de accesibilidad real.

## Tests

`src/lib/keyboard/traces.ts` guarda **secuencias reales de eventos del DOM**, con
el valor del campo después de cada uno. Las de macOS son capturas literales de
`spike-deadkeys/Driver.swift`; el campo `origin` distingue lo capturado de lo
reconstruido y hay que mantenerlo honesto. `engine.test.ts` las reproduce contra
un `<textarea>` real en jsdom.

Existen porque **el orden de eventos no se puede reproducir tecleando en una
sola máquina**: un cambio que funcione en tu Mac puede romper Linux sin que nada
avise. Los dos bugs que ha tenido el motor están fijados como tests con nombre.

`App.roadmap.test.ts`, `App.perfiles.test.ts` y `App.respaldo.test.ts` comprueban,
con la aplicación montada, que cada pieza de las fases 0 a 3 del `ROADMAP.md` está
conectada. Tecleando en una lección ya practicada hay que escribir el texto que se
enseña, no `leccion.text`: a partir del segundo intento es uno nuevo. Para terminar una
lección con fallos, `conFallos()` de `src/pruebas/teclear.ts`: como el cursor espera,
`'x'.repeat(n)` no acaba nunca. Para moverse por la aplicación montada,
`src/pruebas/navegar.ts`, que pulsa los botones de verdad.

`progreso.test.ts` cubre la agregación y los dos almacenes; el caso que más
importa es que un intento rápido y lleno de fallos no fije récord.

`layouts.test.ts` comprueba, entre otras cosas, que **todo carácter de toda
lección sea escribible** con la distribución (`garantias.ts` lo extiende a todo curso). Si añades una lección con un
carácter que ES-ISO no produce, falla ahí en vez de dejar al alumno atascado sin
pista.

## Al tocar el teclado

Los dos bugs encontrados hasta ahora **compilaban limpios y pasaban
`svelte-check` sin errores**. Eran de orden y de estado de composición, y solo
aparecieron ejecutando la app.

En el campo se cancelan Intro (si no toca un salto de línea), las flechas, Inicio, Fin,
las páginas y la autorrepetición de las teclas de un carácter: movían un cursor que no
se ve o metían letras de más. También deshacer y rehacer (`historyUndo`, `historyRedo` y sus
teclas): en WebKit, Ctrl+Z vaciaba el campo entero. No se tocan Retroceso, las teclas
muertas, Tab ni los demás atajos. El Intro que cierra el resultado puede llegar sin `keydown`, y por eso se corta
también en `beforeinput`.

Eso, `Esc` para pausar y el filtro de rebote se escuchan en el propio `<textarea>` y no
tocan una composición a medias (`isComposing`, `keyCode` 229, o una entrada de
composición): ahí la tecla es del método de entrada. Hay tests con las trazas reales,
pero es justo lo que hay que probar a mano.

Los tests ya cubren esos dos casos, pero no sustituyen a ejecutar: cubren el
motor con trazas grabadas, no el método de entrada real del sistema. Si cambias
`engine.ts` o `Drill.svelte`, ejecuta y prueba la lección "Tildes" a mano con el
teclado físico: el cursor no debe avanzar mientras el acento está a medias, y
debe saltar al confirmar.
