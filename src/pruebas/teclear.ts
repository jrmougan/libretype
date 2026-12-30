/**
 * Lo que hay que teclear para acabar un texto fallando a la primera ciertas letras.
 *
 * El cursor espera ante un carácter equivocado, así que `'x'.repeat(n)` ya no termina
 * ninguna lección: cada letra fallada es una equivocada y, detrás, la buena.
 */
export function conFallos(
  texto: string,
  falla: (ch: string, i: number) => boolean = () => true,
): string {
  return [...texto].map((ch, i) => (falla(ch, i) ? `${ch === 'x' ? 'z' : 'x'}${ch}` : ch)).join('');
}
