// Genera los iconos de la aplicación y el favicon a partir de los dos SVG de esta
// carpeta:
//
//     node empaquetado/marca/generar.mjs
//
// `tauri icon` parte de un solo dibujo, y el grande a 16 px es un borrón. Por eso se
// ejecuta dos veces y de la versión pequeña se toman los tamaños de hasta 32 px,
// también dentro del .ico y del .icns, que no son más que contenedores de imágenes.
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const MARCA = join(RAIZ, 'empaquetado/marca');
const ICONOS = join(RAIZ, 'src-tauri/icons');
const PEQUENO = 32;

/** Ancho de un PNG, de su cabecera. */
const anchoPng = (b) => b.readUInt32BE(16);

function leerIco(b) {
  return Array.from({ length: b.readUInt16LE(4) }, (_, i) => {
    const e = 6 + i * 16;
    const inicio = b.readUInt32LE(e + 12);
    return {
      lado: b[e] || 256,
      cabecera: b.subarray(e, e + 8),
      datos: b.subarray(inicio, inicio + b.readUInt32LE(e + 8)),
    };
  });
}

function escribirIco(capas) {
  const indice = Buffer.alloc(6 + capas.length * 16);
  indice.writeUInt16LE(1, 2);
  indice.writeUInt16LE(capas.length, 4);
  let inicio = indice.length;
  capas.forEach((c, i) => {
    const e = 6 + i * 16;
    c.cabecera.copy(indice, e);
    indice.writeUInt32LE(c.datos.length, e + 8);
    indice.writeUInt32LE(inicio, e + 12);
    inicio += c.datos.length;
  });
  return Buffer.concat([indice, ...capas.map((c) => c.datos)]);
}

function leerIcns(b) {
  const partes = [];
  for (let i = 8; i < b.length; i += b.readUInt32BE(i + 4)) {
    partes.push({ tipo: b.toString('latin1', i, i + 4), bloque: b.subarray(i, i + b.readUInt32BE(i + 4)) });
  }
  return partes;
}

function escribirIcns(partes) {
  const cuerpo = Buffer.concat(partes.map((p) => p.bloque));
  const cabecera = Buffer.from('icns\0\0\0\0', 'latin1');
  cabecera.writeUInt32BE(cuerpo.length + 8, 4);
  return Buffer.concat([cabecera, cuerpo]);
}

/** Partes del .icns de 16 y 32 px: color y máscara, y la de 16 en pantalla retina. */
const ICNS_PEQUENAS = new Set(['is32', 's8mk', 'il32', 'l8mk', 'icp4', 'icp5', 'ic04', 'ic05', 'ic11']);

/** Los de `grande`, cambiando los que cumplen `esPequeno` por los de `pequeno`. */
function mezclar(grande, pequeno, clave, esPequeno) {
  return grande.map((x) => {
    if (!esPequeno(x)) return x;
    const otro = pequeno.find((y) => y[clave] === x[clave]);
    if (!otro) throw new Error(`Falta ${x[clave]} en la versión pequeña`);
    return otro;
  });
}

const temporal = mkdtempSync(join(tmpdir(), 'libretype-marca-'));
try {
  const generar = (svg) => {
    const salida = join(temporal, svg);
    execFileSync(process.execPath, [
      join(RAIZ, 'node_modules/@tauri-apps/cli/tauri.js'), 'icon', join(MARCA, svg), '--output', salida,
    ], { stdio: ['ignore', 'ignore', 'inherit'], cwd: RAIZ });
    return salida;
  };
  const grande = generar('icono.svg');
  const pequeno = generar('icono-pequeno.svg');

  // Solo los que ya usa el escritorio: `tauri icon` saca además los de iOS y Android.
  for (const nombre of readdirSync(ICONOS)) {
    const deGrande = readFileSync(join(grande, nombre));
    const dePequeno = readFileSync(join(pequeno, nombre));
    let datos;
    if (nombre.endsWith('.ico')) {
      datos = escribirIco(mezclar(leerIco(deGrande), leerIco(dePequeno), 'lado', (c) => c.lado <= PEQUENO));
    } else if (nombre.endsWith('.icns')) {
      datos = escribirIcns(mezclar(leerIcns(deGrande), leerIcns(dePequeno), 'tipo', (p) => ICNS_PEQUENAS.has(p.tipo)));
    } else {
      datos = anchoPng(deGrande) <= PEQUENO ? dePequeno : deGrande;
    }
    writeFileSync(join(ICONOS, nombre), datos);
  }
  copyFileSync(join(MARCA, 'icono-pequeno.svg'), join(RAIZ, 'public/favicon.svg'));
} finally {
  rmSync(temporal, { recursive: true, force: true });
}
