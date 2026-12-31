# La marca

Una tecla terracota con canto sobre crema, y en ella la rayita en relieve de la F y
la J: lo que permite volver a la fila de reposo sin mirar.

- `icono.svg` es el maestro, para 44 px o más.
- `icono-pequeno.svg` es la versión de 16 a 32 px y el favicon.
- `src/lib/components/Marca.svelte` es el mismo dibujo dentro de la aplicación, sin la
  placa y con los colores del tema.

Al cambiar cualquiera de los SVG:

    node empaquetado/marca/generar.mjs

regenera `src-tauri/icons/` y `public/favicon.svg`. Usa `tauri icon`, que no necesita
compilar el backend.
