# Prueba manual con lectores de pantalla

Guion para que una persona lo ejecute de principio a fin y deje registrado qué
anuncia cada lector. **Todavía no se ha ejecutado con un lector real en ninguna
plataforma**: lo que hay hasta ahora son los tests de jsdom, que comprueban
atributos y no lo que de verdad se oye.

## Por qué hace falta y qué no se espera

LibreType corre en tres motores web distintos, y cada uno expone a los lectores
de pantalla **un árbol de accesibilidad distinto**:

| Plataforma | Motor | Lector | API de accesibilidad |
|---|---|---|---|
| Linux | WebKitGTK | Orca | AT-SPI2 |
| macOS | WKWebView | VoiceOver | NSAccessibility |
| Windows | WebView2 (Chromium) | NVDA | UIA / IA2 |

Que algo funcione en uno no dice nada de los otros dos. Los tests de jsdom
comprueban atributos (`role`, `aria-*`), no lo que de verdad se anuncia.

**Lo que no se evalúa aquí:** la práctica en sí no está pensada para personas
ciegas (el modo específico queda fuera de la 1.0). Lo que sí se exige —EN 301
549, RD 1112/2018— es que el *chrome* sea operable y se entienda: la barra, Inicio,
Ajustes, Progreso y los diálogos. También lo usan personas
con baja visión que se apoyan en el lector a ratos.

## Preparación

1. Instala la versión a probar (el `.deb`, el `.dmg` o el `.msi` de la Release,
   no `pnpm dev`: el motor tiene que ser el de la plataforma).
2. Empieza **sin datos**, para pasar por la primera apertura. El
   identificador de la app es `io.github.jrmougan.libretype`; mueve a otro sitio
   el directorio de configuración (donde está `libretype.db`) y el del WebView
   (donde están las preferencias):
   - Linux: `~/.config/io.github.jrmougan.libretype/` y
     `~/.local/share/io.github.jrmougan.libretype/`.
   - macOS: `~/Library/Application Support/io.github.jrmougan.libretype/` y
     `~/Library/WebKit/io.github.jrmougan.libretype/`.
   - Windows: `%APPDATA%\io.github.jrmougan.libretype\` y
     `%LOCALAPPDATA%\io.github.jrmougan.libretype\`.
3. Arranca el lector antes que la aplicación:
   - **Orca**: `Super+Alt+S` en GNOME, o `orca` desde un terminal. Modo de
     navegación con `Insert+A` (o `BloqMayús+A` en distribución portátil).
   - **VoiceOver**: `Cmd+F5`. Rotor con `VO+U` (`VO` = `Ctrl+Opción`).
   - **NVDA**: `Ctrl+Alt+N`. Alterna modo foco / navegación con `NVDA+Espacio`.
4. Ten a mano la tabla de resultados del final y anota **la frase literal** que
   dice el lector cuando no coincida con lo esperado.

En todo el guion, «recorre» significa con `Tab` y `Mayús+Tab`, sin ratón. Lo
esperado está escrito en términos de rol y nombre; cada lector lo dice con sus
palabras («botón», «button», «pulsador»).

## 1. Primera apertura

| # | Acción | Qué debe anunciarse |
|---|---|---|
| 1.1 | Abre la app | El título de la ventana, «LibreType». En esta primera pantalla el foco no se mueve solo: se queda al principio del documento, y el primer `Tab` va a «Ajustes» y el segundo a «Texto al 100%». El encabezado de nivel 2 es «Aprende a escribir sin mirar el teclado, a tu ritmo». (En las aperturas siguientes el foco sí cae en un botón: 3.1 y 7.4.) |
| 1.2 | Recorre el selector de tamaño | Grupo «¿Lees bien este texto?». Cuatro botones de alternar: «Texto al 100%, pulsado», «Texto al 125%, no pulsado»… |
| 1.3 | Pulsa «Texto al 200%» | Cambia a «pulsado» y «Texto al 100%» deja de estarlo. El nombre del grupo no cambia. La página **no** se desplaza. |
| 1.4 | `Ctrl+−` dos veces y `Ctrl+0` | La escala baja y vuelve al 100%. El lector no tiene por qué anunciarlo, pero no debe perder el foco. |
| 1.5 | Recorre las dos opciones de tono | Encabezado de nivel 2 «¿Cómo prefieres que sea la aplicación?». Dos botones cuyo nombre incluye «Con celebración» y «Tranquila» y su descripción. No se lee la muestra decorativa («¡Has llegado al final!») como texto suelto. |
| 1.6 | Elige «Tranquila» | Pasa a «Antes de empezar». El foco va al encabezado del primer paso, «La espalda apoyada y los pies en el suelo», y se anuncia. |

## 2. Antes de empezar (colocación de manos)

| # | Acción | Qué debe anunciarse |
|---|---|---|
| 2.1 | Recorre la pantalla | «Antes de empezar · paso 1 de 8», el encabezado del paso y su texto, que se puede leer entero en modo navegación. La navegación «Pasos de "Antes de empezar"» con «Anterior» (desactivado en el primero) y «Siguiente». Al cambiar a un paso sin comprobación, el foco va al encabezado nuevo y se anuncia. |
| 2.2 | Llega a un paso que pide pulsar una tecla (el tercero, «Cada dedo tiene su tecla») | El foco va al campo «Zona de prueba» y se dice qué tecla pulsar: «Pulsa la A (meñique izquierdo)». En lugar de «Siguiente», se alcanza con `Tab` el botón «Saltar esta comprobación». |
| 2.3 | Termina o salta hasta el final y pulsa «Ir a la primera lección» | Lleva a la presentación de la lección 1, «Teclas nuevas: A, S, D, F, J, K, L y Ñ», con el foco en «Probar las teclas». |

## 3. Inicio y la barra de práctica

| # | Acción | Qué debe anunciarse |
|---|---|---|
| 3.1 | Abre la aplicación con alguna lección superada | El foco está en «Seguir con la lección N». `Intro` lleva a la presentación de sus teclas («Tecla nueva: la tilde»), con el foco en «Probar las teclas». `Tab` llega a «Ir directamente al texto», que pasa el foco al campo de práctica. Si esa lección ya se había practicado, se entra directamente al campo. |
| 3.2 | Recorre «Tu camino» con `Tab` | Cada lección es un botón con su número, su título, «Teclas nuevas: …» y su estado: «Superada», «Te toca», «Disponible» o «Se abre al superar la anterior». **Recibir el foco no cambia de pantalla** (WCAG 3.2.2). |
| 3.3 | `Intro` en una lección cerrada | No se abre nada y el foco no se mueve. Se anuncia por la región viva: «Mayúsculas»: Se abre al superar la anterior. Ahora toca «Tildes». |
| 3.4 | Navega por encabezados | «LibreType» de nivel 1; lo que toca, «Tu camino» y «Más formas de practicar» de nivel 2; las etapas de nivel 3. |
| 3.5 | En la práctica, `Mayús+Tab` desde el campo hasta la barra | Botón «Ver las teclas» (o el de la explicación, «Ocultar» o «¿Qué se practica?», donde no hay teclas que presentar), botón «Pausar» (con su atajo, Escape) y botón «Inicio». El encabezado de nivel 1 es la lección: «5 · Tildes». Velocidad y precisión dicen «todavía no» hasta llevar 20 caracteres. |
| 3.6 | «Inicio» con más de 20 caracteres escritos | Grupo «¿Lo dejamos aquí?», «Esta práctica no se guardará.», con el foco en «Seguir practicando». |
| 3.7 | En «Repasar lo aprendido», el desplegable «Hasta la lección:» y flecha arriba | Se anuncia la opción y la pista «Pulsa Intro para usarlo · Esc para volver». El texto **no cambia** hasta pulsar `Intro`. (Empieza en la última lección abierta, así que la flecha abajo no tiene adónde ir.) |

## 4. Práctica

| # | Acción | Qué debe anunciarse |
|---|---|---|
| 4.1 | Foco en el campo | Un campo de texto editable con el nombre «Campo de práctica: 1 · Fila de reposo» y, **después**, la descripción «Texto: …» con el texto de la lección. El nombre no lleva el texto entero, y al volver el foco al campo no se repite la lección como nombre. |
| 4.2 | Teclea una letra | Se anuncia la pista de la siguiente tecla (por ejemplo, «s» con el anular izquierdo) por la región viva, sin interrumpir a lo bruto. |
| 4.3 | `Esc` en el campo | Se pausa: el foco pasa al botón «Seguir», dentro del grupo «Práctica en pausa», con «Lo que llevas escrito te espera aquí.». `Intro` o `Esc` siguen y devuelven el foco al campo. |
| 4.4 | Lección «Tildes» con `´` + `a` | `Esc` a mitad del acento **no** pausa: cancela el acento, como en cualquier campo del sistema. |
| 4.5 | Termina la lección | Se abre un diálogo con nombre (el titular: «Lección superada» o, sin llegar al objetivo, «Has escrito 79 letras a la primera»…) y descripción (el detalle, las teclas aprendidas, la precisión y las palabras por minuto). Se anuncia **una sola vez**, no dos. El foco empieza en el titular y al momento pasa al botón principal: anotar si eso corta la lectura. |
| 4.6 | Recorre el diálogo | Botones «Siguiente: …» con el nombre de la lección, «Repetir» e «Inicio» (o «Nuevo texto», «Otra práctica»…). Debajo sale como mucho una frase más: si algo costó, «Las teclas que más costaron esta vez: …» y un botón con sus nombres («Practicar la E y la J»); si se llegó al objetivo y hay teclas recién ganadas, «… ya te salen con soltura: en el teclado verás un punto en su lugar.». `Esc` vuelve a la misma lección. |
| 4.7 | Espera el recordatorio de pausa (ponlo a 15 min en Ajustes) | No se anuncia nada mientras se practica. Sale en el siguiente resultado, o al pausar, como parte de la descripción de la tarjeta, y no se lleva el foco. |

## 5. Ajustes

| # | Acción | Qué debe anunciarse |
|---|---|---|
| 5.1 | Abre «Ajustes» | Diálogo «Ajustes», con el foco en su título. `Tab` no sale del diálogo. |
| 5.2 | Recorre las pestañas y cada grupo | Lista de pestañas «Secciones de ajustes» con cuatro («Ver mejor», «Practicar», «Sonido y tono», «Este equipo»), su posición y cuál está seleccionada. Las flechas, Inicio y Fin cambian de sección; `Tab` entra en ella. Cada grupo de botones se anuncia con su etiqueta («Tamaño del texto», «Tipo de letra», «Tema», «Contraste», «Animaciones», «Letras del teclado en pantalla», «Longitud de los textos», «Velocidad y precisión mientras practicas», «Recordarme descansar», «Si a veces una tecla se repite sin querer», «Sonido», «Cómo te habla», «Actualizaciones») y cada botón como de alternar, con su estado pulsado/no pulsado. |
| 5.3 | Deslizador «Ajuste fino» | Se anuncia como control deslizante con el valor en porcentaje («125%»), no como «1.25». Las flechas lo mueven de 5 en 5. |
| 5.4 | Contraste «Alto» | Visualmente: negro sobre blanco (o al revés con tema oscuro), bordes marcados, foco más grueso. El lector anuncia el cambio de estado del botón. |
| 5.5 | Sonido «Con sonido» | Suena una muestra. Aparece el deslizador «Volumen», con su valor en porcentaje. El sonido no tapa la voz del lector. |
| 5.6 | «Tu teclado» | Se lee como texto, no como un cuadro combinado: por ahora hay una sola distribución. |
| 5.7 | «Este equipo»: exportar / importar / borrar | Botones con nombre. Exportar anuncia dónde se ha guardado. Un fichero que no es una copia se anuncia como alerta al elegirlo, sin preguntar nada; si es uno de lecciones, la alerta manda a «Tus lecciones». Con uno válido, un grupo con «Copia de Ana: 42 prácticas, la última del 13 de diciembre.» y los botones «Combinar», «Sustituir lo que hay» y «Cancelar», con el foco en «Cancelar». Tras borrar se anuncia «Progreso borrado. Tus lecciones siguen aquí.» y el foco queda en el título del diálogo. `Esc` durante una confirmación cancela solo esa pregunta. |
| 5.8 | «Quién practica en este equipo» | Lista de perfiles; el activo dice «practicando ahora». Cada botón dice de quién es («Practicar como Ana», «Borrar el perfil de Ana»). Borrar pide confirmación, con el foco en «Cancelar». |
| 5.9 | «Para el docente» | Botones «Informe de … para imprimir» y «Abrir copias de varios alumnos». Al abrir un informe el foco va a su título. La tabla de la clase tiene título y cabeceras, y cada botón dice de quién es: «Ver el informe de Ana». |

## 6. Progreso

| # | Acción | Qué debe anunciarse |
|---|---|---|
| 6.1 | Abre «Progreso» con alguna práctica hecha | Diálogo «Progreso» con el título del tono («Tu progreso»; con varios perfiles, «Tu progreso · Ana») y el foco en él. Un solo encabezado de nivel 2, no dos. |
| 6.2 | Lee desde el principio | La frase de resumen; el mapa del teclado, como imagen con cuántas teclas hay en cada grupo; la lista de los tres grupos con el nombre de sus teclas, y las cifras «Teclas con soltura: X de N», «Esta semana» (solo si se ha practicado en ella) y «Tiempo practicando». Después, el botón «Practicar las que cuestan» o «Seguir practicando». **No aparece ninguna racha.** |
| 6.3 | La gráfica | Se anuncia como imagen con el nombre «Palabras por minuto, media de cada día» y su descripción (días, primero, último y máximo). No se leen las barras una a una ni números sueltos del SVG. |
| 6.4 | Abre «Ver el detalle» y recorre las tablas | Se anuncia contraído y expandido. Regiones con nombre («Marca por lección» y «Evolución por días») que se pueden enfocar y desplazar con el teclado; cabeceras de columna y de fila que el lector repite al moverse por las celdas. La nota del umbral se lee entera, con su «Sin velocidad mínima». |

## 7. Otros modos y pantallas

| # | Acción | Qué debe anunciarse |
|---|---|---|
| 7.1 | «Tu propio texto» | Encabezado «Tu propio texto», con el foco en el campo «Tu texto», y los botones «Empezar a teclear» y «Guardar como lección». Un texto vacío o imposible se anuncia como alerta, sin perder lo escrito. |
| 7.2 | «Coger soltura» | El campo «Campo de práctica: Coger soltura». Al terminar, el diálogo «Práctica terminada» con la valoración, comparada con el ritmo propio. |
| 7.3 | «Busca tu punto de partida» | Tarjeta con encabezado, que recibe el foco, y botones «Empezar la prueba» y «Prefiero las lecciones». El campo se llama «Campo de práctica: Busca tu punto de partida · Parte 1 de 5», y al pasar de parte cambia el número. Si una parte cuesta, el foco va al encabezado «Puede que este sea tu punto de partida», con «Probar otra vez» y «Empezar por aquí». Al acabar va a «Ya tienes tu punto de partida», con el botón «Ir a …» y el nombre de la lección, o a «Ya conoces todo el teclado». Ninguna tarjeta da cifras de velocidad ni de precisión. |
| 7.4 | Con dos perfiles, cierra y abre | Encabezado «¿Quién practica?», con el foco en el primer nombre. Cada perfil es un botón. «No estoy en la lista» abre el campo «Tu nombre o un alias» y le da el foco; un nombre que no vale se anuncia como alerta y el campo queda marcado como no válido. |

## Resultados

Copia esta tabla por cada plataforma probada. Una fila por paso que **no** se
comporte como se espera; si todo va bien, déjalo dicho en una línea.

- Plataforma y versión del sistema:
- Versión de LibreType:
- Lector y versión:
- Fecha y quién lo prueba:

| Paso | Qué ha anunciado (literal) | Qué se esperaba | Gravedad (bloquea / molesta / detalle) |
|---|---|---|---|
| | | | |

Los fallos que **bloquean** (no se puede llegar a un control, el foco se queda
atrapado o se pierde, algo se anuncia con un nombre que no es) van a una issue
cada uno, con la plataforma en el título.
