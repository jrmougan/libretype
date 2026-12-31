# Declaración de accesibilidad de LibreType

LibreType quiere que cualquier persona pueda aprender a escribir con el teclado, también
quien ve mal, a quien le tiemblan las manos o quien nunca ha usado un ordenador. Aquí se
dice qué se cumple, qué no, y qué está sin comprobar.

Se toman como referencia las pautas WCAG 2.2, nivel AA, y la norma EN 301 549, que en
España aplica el Real Decreto 1112/2018. **LibreType cumple esas normas en parte**: lo que
falta está más abajo. Es una autoevaluación del propio proyecto. **No hay auditoría
externa.**

## Qué se cumple

- **Texto del 100% al 200%** en toda la aplicación, desde la primera pantalla.
- **Contraste**: 4,5:1 o más en el texto y 3:1 en los contornos de los controles, en los dos
  tonos y en claro y oscuro. Hay además un alto contraste propio, a 7:1 en el texto, y se
  respeta el del sistema.
- **Tipografía para dislexia** (OpenDyslexic), incluida en la aplicación.
- **Todo se maneja con el teclado**, con el foco siempre a la vista.
- **Nada se dice solo con el color**: cada estado lleva también texto, forma o subrayado.
- **Botones y campos de 44 píxeles o más** de alto.
- **Movimiento reducido**: si el sistema lo pide, no hay animaciones.
- **Sin límite de tiempo**: se puede pausar cuando se quiera.
- **Pulsaciones repetidas por temblor**: hay un filtro opcional en Ajustes.

El contraste se mide en cada cambio con pruebas automáticas. Las pantallas se revisan con
axe y a cuatro tamaños de ventana con `herramientas/recorrido.mjs`, en Chromium. Una
herramienta automática solo encuentra parte de los problemas.

## Qué no se cumple

- **La práctica no está pensada para personas ciegas.** Consiste en leer un texto en la
  pantalla y copiarlo mirando una pista visual. El lector de pantalla recibe el texto y
  avisos de qué tecla toca, pero no hay un modo de práctica para quien no ve.
- **Algunas pantallas hay que desplazarlas**, sin que se pierda contenido:
  - Inicio, en todas las ventanas y también al 100%: es una pantalla para leer, no para
    teclear.
  - Con la letra al 200% en ventanas pequeñas (1024x640 o menos), además la primera
    pantalla, la elección de persona, el texto propio y, unos píxeles, «Repasar lo
    aprendido». Con la tipografía para dislexia, también la entrada de la prueba para
    encontrar el punto de partida.
  - A 960x600 y con la letra al 100%, a la entrada de esa prueba le sobran unos píxeles.
- **Con la letra al 200%, la pista de cada tecla se acorta** y, si no cabe, baja de
  tamaño antes que perder el nombre del dedo.
- **Las letras del teclado dibujado no crecen al mismo ritmo que el resto**: el teclado
  tiene que caber entero en la ventana.

## Qué no se ha comprobado

- **No se ha probado con lectores de pantalla reales** (Orca, VoiceOver, NVDA). Los
  controles llevan nombre y función, pero nadie ha escuchado aún cómo suenan. El guion
  de la prueba está en [prueba-lectores-pantalla.md](prueba-lectores-pantalla.md).
- **No se ha probado con personas con discapacidad** ni con productos de apoyo como
  pulsadores o control por voz.

## Atajos de teclado

| Tecla | Qué hace |
| --- | --- |
| Tab y Mayús+Tab | Ir al control siguiente o al anterior |
| Intro o Espacio | Pulsar el botón que tiene el foco |
| Esc | Pausar la práctica, o cerrar el panel abierto |
| Ctrl y + | Letra más grande |
| Ctrl y − | Letra más pequeña |
| Ctrl y 0 | Letra al 100% |
| Flechas | Cambiar de sección en Ajustes |

En macOS, Cmd en lugar de Ctrl.

## Si algo te impide usarla

Cuéntalo en [GitHub](https://github.com/jrmougan/libretype/issues): qué intentabas hacer,
qué ha pasado, qué sistema usas y, si es el caso, con qué producto de apoyo. Hace falta una
cuenta de GitHub; por ahora no hay otra vía de contacto.

LibreType es un proyecto voluntario. Cada problema de accesibilidad se trata como un fallo,
no como una mejora, pero no se puede prometer un plazo.

Última revisión: diciembre de 2026.
