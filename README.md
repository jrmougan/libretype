# LibreType

LibreType es un tutor de mecanografía en español para todas las edades, de niños a personas mayores. Enseña a escribir sin mirar el teclado, a tu ritmo. No recoge ningún dato: tu progreso se queda en tu ordenador.

Funciona en Windows, macOS y Linux: ver [Instalación y actualizaciones](#instalación-y-actualizaciones).

Construido sobre **Tauri v2**, **Svelte 5** y **Rust**, LibreType combina la ligereza y seguridad de un backend nativo con una interfaz reactiva, moderna y accesible.

---

## Cómo es por dentro

1. **La primera vez** pregunta si la letra se lee bien y cómo prefieres que sea la aplicación: tranquila o con celebración. Después, «Antes de empezar» enseña a colocar la espalda, las manos y los dedos, con dibujos y sin medir nada.
2. **Inicio** dice qué toca con un solo botón y enseña el camino entero: 16 lecciones por etapas, con las superadas, la siguiente y las que faltan. Quien ya escribe algo puede buscar su punto de partida.
3. **Cada lección** presenta sus teclas nuevas, las calienta un momento y pasa al texto. Si te equivocas, el cursor te espera. Al terminar dice qué teclas han costado y qué viene después.
4. **Otras formas de practicar**: repasar lo aprendido, ganar soltura con las palabras más frecuentes, pegar un texto propio o preparar tus lecciones.
5. **Progreso** compara a cada persona consigo misma: qué teclas salen con soltura y cuáles conviene repasar.

---

## Características principales

- **Español primero**: El temario de aprendizaje no sigue el orden tradicional en inglés (reposo, superior, inferior), sino uno derivado de frecuencias reales sobre un corpus de 50.000 palabras en español (`investigacion/frecuencias.py`). El **13 %** de las palabras en español contienen tildes, diéresis o eñe, y la tecla `´` se pulsa con más frecuencia que la `p`. Por ello, las tildes se enseñan temprano (lección 5 de 16) utilizando palabras reales.
- **Todo cabe en la ventana, sin scroll**: Para aprender mecanografía sin mirarse las manos, el alumno debe ver en un solo golpe de vista el texto objetivo, la pista del dedo y el teclado en pantalla. La ventana tiene un tamaño mínimo de 960×600 (se abre a 1280×800) y una jerarquía de adaptación que evita que el teclado se vuelva ilegible.
- **Retirada progresiva de ayudas visuales**: El teclado en pantalla actúa como apoyo inicial. Cuando una tecla ya sale con soltura (precisión ≥ 90 % y al menos 8 intentos), su letra se desvanece y se sustituye por un punto discreto para romper el hábito de buscar la tecla en la pantalla.
- **Tono y preferencias respetuosas**: Evita la *design disqualification* (la sensación de exclusión al enfrentarse a interfaces infantiles o condescendientes). Hay una versión tranquila y otra con celebración, de colores vivos y teclas con más relieve; se elige por gusto, sin preguntar jamás la edad, y las dos tienen lo mismo en el mismo sitio.
- **Accesibilidad desde los cimientos**: Diseñada siguiendo las pautas WCAG 2.2 y el estándar europeo EN 301 549 (RD 1112/2018), aunque sin auditoría externa. Escalado de interfaz (100 % a 200 %), tipografía para dislexia, modos de alto contraste, reducción de movimiento y ningún estado transmitido únicamente por color. Qué se cumple y qué no, en la [declaración de accesibilidad](docs/accesibilidad.md).
- **Tus propias lecciones**: Crea, edita, duplica, practica y borra lecciones con el texto que quieras desde *Tus lecciones*, en Inicio. Se pueden exportar e importar como fichero JSON para pasárselas a otra persona, sin red. Cada carácter se comprueba contra la distribución elegida y, si alguno no se puede teclear, se indica cuál y dónde. No desbloquean el temario ni hacen que el teclado retire letras (ver `AGENTS.md`).
- **Privacidad y persistencia local**: Sin cuentas de usuario, sin telemetría ni servidores remotos; lo único que se consulta por internet es si hay versión nueva, y se puede desactivar. El progreso se guarda localmente en SQLite (`tauri-plugin-sql`), con respaldo automático en `localStorage` en entorno de desarrollo web.

---

## Arquitectura: El motor de dos canales

El núcleo de LibreType (`src/lib/keyboard/engine.ts`) implementa una arquitectura de **dos canales independientes**.

Esta decisión técnica es el resultado de dos *spikes* de investigación con eventos sintéticos reales (`spike-deadkeys/`) que compararon motores web contra campos nativos del sistema (`WKWebView` vs. `NSTextView` en macOS; `WebKitGTK` vs. `GtkTextView` en Linux):

1. **El orden de eventos del DOM varía entre plataformas**: En macOS/WKWebView la composición precede al evento `keydown` (WebKit #165004), mientras que en Linux/WebKitGTK ocurre al revés. No se puede predecir un orden universal.
2. **El resultado de las teclas muertas (*dead keys*) depende del sistema**: La combinación `´` + Espacio produce `´` en macOS y `'` en Linux GTK.

Para garantizar un funcionamiento consistente y robusto en cualquier sistema operativo:

- **Canal A (Físico)**: Escucha `keydown` y `keyup` utilizando exclusivamente `event.code` (posición física según la norma ES-ISO). Resalta al instante la tecla física y el dedo correspondiente sin esperar a la composición de acentos.
- **Canal B (Caracteres)**: Lee el valor confirmado (`committed`) directamente desde un `<textarea>` real (accesible al IME del sistema pero fuera de la vista del usuario). La posición de la lección solo avanza cuando un carácter o palabra se confirma definitivamente.

---

## Arquitectura: lecciones y cursos

El temario son datos (`src/lib/lecciones/cursos/`) y se consulta siempre a través de `src/lib/lecciones/catalogo.ts`. Para añadir un curso basta con crear su fichero de datos y añadirlo a `cursos/index.ts`: el camino de Inicio, el progreso y las comprobaciones de coherencia (`garantias.ts`) lo recogen sin tocar nada más.

Las lecciones personalizadas se guardan en SQLite (migración 3) o, en el navegador, en `localStorage`. Al exportar en la aplicación de escritorio, el fichero se guarda en tu carpeta de Descargas y se muestra la ruta completa. El formato es JSON versionado:

```json
{
  "formato": "libretype-lecciones",
  "version": 1,
  "creadoEn": "2026-11-04T10:00:00.000Z",
  "lecciones": [
    { "id": "propia:…", "titulo": "Refranes", "descripcion": "", "texto": "a quien madruga Dios le ayuda" }
  ]
}
```

---

## Público objetivo

LibreType está concebido tanto para:

- **Niños y jóvenes**: Que se inician en el uso del ordenador o el teclado físico escolar.
- **Adultos y personas mayores**: Que desean mejorar su soltura, reaprender hábitos posturales o afianzar la memoria muscular.

La aplicación incluye la **lección cero** («Antes de empezar», `src/lib/components/LeccionCero.svelte`), una guía postural centrada en la colocación de las manos sobre los relieves guía de las teclas `F` y `J`, sin presiones de tiempo ni puntuaciones.

---

## Requisitos previos

- [mise](https://mise.jdx.dev/getting-started.html), que instala las versiones exactas
  fijadas en `mise.toml`: Node 26.15.1, pnpm 12.31.0 (la de `packageManager`) y
  Rust 1.101.0 con `rustfmt` y `clippy`.
- Dependencias del sistema para Tauri (ver [guía de requisitos de Tauri](https://v2.tauri.app/start/prerequisites/)).
  En Linux hacen falta también para `clippy`, `cargo test` y `cargo build`, no solo
  para empaquetar.

Sin mise sigue funcionando con Node 26, pnpm 12 y Rust 1.94 o superior, pero
son las versiones de `mise.toml` las que usa CI.

---

## Entorno con mise

```bash
mise trust
mise install
mise run setup   # pnpm install --frozen-lockfile; repetirlo no cambia nada
mise run dev     # frontend en el navegador (localhost:5173)
```

| Comando | Acción |
| --- | --- |
| `mise run setup` | Instalar las dependencias bloqueadas del frontend |
| `mise run dev` | Frontend en el navegador (puerto fijo 5173) |
| `mise run tauri:dev` | Aplicación de escritorio completa |
| `mise run lint` | `svelte-check` + `tsc`, `cargo fmt --check` y `clippy -D warnings` |
| `mise run test` | Vitest con cobertura y `cargo test`, sin watch |
| `mise run check` | `lint` y `test` en una pasada, lo mismo que el job de CI |
| `mise run build` | Bundle del frontend y `cargo build --locked` |
| `mise run tauri:build` | Binario empaquetado e instaladores |

No hay `.env`, base de datos ni servicios. El servidor de desarrollo usa el
puerto 5173 de forma estricta porque Tauri apunta a él (`devUrl`): en varios
worktrees a la vez, solo uno puede tener `dev` o `tauri:dev` arrancado. `check`,
`test` y `build` sí pueden ejecutarse en paralelo. Los scripts de pnpm de abajo
siguen disponibles, también como `mise exec -- pnpm …`.

## Comandos de desarrollo

Instalar dependencias del proyecto:

```bash
pnpm install
```

Ejecutar el entorno de desarrollo:

```bash
# Frontend en el navegador (localhost:5173, con persistencia en localStorage)
pnpm dev

# Aplicación de escritorio completa con Tauri (con persistencia en SQLite)
pnpm tauri:dev
```

Verificación de código y pruebas:

```bash
# Comprobación de tipos con svelte-check y tsc (debe arrojar 0 errores)
pnpm check

# Ejecutar la suite completa de tests con Vitest
pnpm test

# Ejecutar tests en modo escucha continua
pnpm test:watch

# Ejecutar un test concreto por patrón o fichero
pnpm test -- -t "acento cancelado"
pnpm test src/lib/keyboard/layouts.test.ts
```

Compilación y empaquetado para producción:

```bash
# Compilar bundle web para producción
pnpm build

# Generar binario ejecutable e instalador de escritorio
pnpm tauri:build
```

Backend Rust (dentro de `src-tauri/`):

```bash
cd src-tauri
cargo check
cargo build
```

---

## Medidas en el navegador

jsdom no maqueta, así que los tests no ven si algo se recorta o hay que desplazarse. `herramientas/recorrido.mjs` abre todas las pantallas a cuatro tamaños de ventana, al 100 % y al 200 %, y con la tipografía para dislexia, y mide desbordes, tamaños, contraste y reglas de axe. Usa Playwright, que no es dependencia del proyecto: cómo instalarlo aparte y lanzarlo está al principio del fichero.

---

## Spikes y validaciones de dead keys

En el directorio `spike-deadkeys/` se encuentran los bancos de prueba nativos para evaluar el comportamiento de teclas muertas y composición:

```bash
cd spike-deadkeys

# macOS: Ejecutar comparación WKWebView vs NSTextView
swiftc -O Driver.swift -o driver && ./driver

# Linux (con OrbStack o contenedor Ubuntu):
orb -m spike bash linux/run.sh
```

---

## Instalación y actualizaciones

LibreType es gratis y no pide crear ninguna cuenta. No recoge ningún dato: tu progreso se queda en tu ordenador.

| Tu ordenador | Cómo se instala |
| --- | --- |
| Windows | El `.exe` de la [última versión](https://github.com/jrmougan/libretype/releases/latest) |
| macOS | El `.dmg` de la [última versión](https://github.com/jrmougan/libretype/releases/latest) |
| Debian y Ubuntu | El repositorio apt, aquí debajo |
| Otro Linux | El `.AppImage` de la [última versión](https://github.com/jrmougan/libretype/releases/latest) |

Los instaladores todavía van sin firmar, así que el sistema avisa la primera vez. En Windows, en el aviso de SmartScreen, pulsa «Más información» y «Ejecutar de todas formas». En macOS, intenta abrirla una vez y después ve a Ajustes del Sistema, «Privacidad y seguridad», «Abrir igualmente». En los Mac con chip de Apple el aviso puede decir que la aplicación está dañada: no lo está, pero todavía no hay una forma sencilla de abrirla (punto 4.2 del [ROADMAP](ROADMAP.md)).

Para las actualizaciones hay dos caminos, y la aplicación sabe en cuál está.

### Debian y Ubuntu: repositorio apt

Es el recomendado en esas distribuciones, porque LibreType se mantiene al día con el resto del sistema:

```bash
curl -fsSL https://jrmougan.github.io/libretype/apt/libretype-archive-keyring.gpg \
  | sudo tee /usr/share/keyrings/libretype-archive-keyring.gpg > /dev/null

echo "deb [signed-by=/usr/share/keyrings/libretype-archive-keyring.gpg] \
https://jrmougan.github.io/libretype/apt stable main" \
  | sudo tee /etc/apt/sources.list.d/libretype.list

sudo apt update && sudo apt install libre-type
```

El paquete se llama **`libre-type`**, con guion: lo deriva Tauri del `productName` partiendo el CamelCase, y no hay forma de cambiarlo sin renombrar la aplicación.

Requiere `libwebkit2gtk-4.1-0`, así que funciona en Ubuntu 22.04+ y Debian 12+, y solo se publica para **amd64**. `sudo apt upgrade` trae las versiones nuevas; que se instalen solas requiere configurar `unattended-upgrades` para orígenes de terceros, cosa que por defecto no hace.

### Windows, macOS y AppImage: la aplicación te avisa

En AppImage, macOS y Windows, LibreType mira al arrancar si hay una versión nueva y lo avisa en la barra de arriba. Nunca se instala por su cuenta: descargarla es un clic, e instalarla y reiniciar, otro, porque reiniciar a mitad de una lección tiraría el intento por la borda.

Es la única petición de red que hace la aplicación —un fichero JSON público en GitHub— y se puede desactivar en Ajustes. Instalada por apt o dnf, ni siquiera eso: manda el gestor de paquetes y la aplicación no consulta nada.

### Aulas, bibliotecas y centros de mayores

Varias personas pueden compartir un equipo con un perfil cada una (un alias,
sin contraseña). Quien administra los equipos puede apagar las actualizaciones
y fijar el perfil con el que se abre con un fichero de política del sistema, e
instalar en Windows sin red (el instalador lleva WebView2 completo). Está en
[`docs/instalacion-gestionada.md`](docs/instalacion-gestionada.md).

### Puesta en marcha (solo para quien publique)

Ambos caminos necesitan secretos en el repositorio de GitHub. Sin ellos, `release.yml` y `apt.yml` fallan a propósito en vez de publicar algo roto.

**1. Firma del actualizador.** No tiene nada que ver con firmar el binario para Gatekeeper o SmartScreen: es una clave minisign, es gratis y no necesita cuenta de Apple ni certificado de Windows.

```bash
pnpm tauri signer generate -w ~/.tauri/libretype.key
```

- La **pública** que imprime va en `src-tauri/tauri.conf.json`, en `plugins.updater.pubkey`.
- La **privada** (`~/.tauri/libretype.key`) va en el secreto `TAURI_SIGNING_PRIVATE_KEY`, y su contraseña en `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.

`release.yml` activa `bundle.createUpdaterArtifacts` al empaquetar para generar los archivos de actualización y sus firmas. Las compilaciones locales y de comprobación no necesitan la clave privada.

> Guarda la privada también fuera de GitHub. Si se pierde, quien ya tenga la aplicación instalada no podrá volver a actualizarla y tendrá que reinstalar a mano.

**2. Firma del repositorio apt.** Una clave GPG que firma el índice; es lo que hace que apt no exija `[trusted=yes]` a cada usuario.

```bash
gpg --quick-generate-key "LibreType <tu@correo>" default sign never
gpg --armor --export-secret-keys <ID>   # → secreto APT_GPG_PRIVATE_KEY
```

La contraseña, si la tiene, va en `APT_GPG_PASSPHRASE`. Además hay que activar GitHub Pages con **GitHub Actions** como origen.

Después, `apt.yml` reconstruye el repositorio entero al publicar cada Release, a partir de los `.deb` de todas las releases estables. Se reconstruye desde cero a propósito: así el repositorio es siempre una función de lo que hay en GitHub y no puede quedarse un paquete huérfano ni un índice desfasado.

Para probarlo sin publicar nada, hay una prueba de punta a punta con un `apt` de verdad —instala, actualiza y comprueba que un índice o una firma manipulados se rechazan:

```bash
# Dentro de Linux (orb, o un contenedor Ubuntu)
bash empaquetado/apt/probar-repo.sh
```

Corre también en CI, en el job `Repositorio apt`.

---

## Licencia

Distribuido bajo la licencia [MIT](LICENSE).
