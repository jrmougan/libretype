/**
 * Cuándo toca sugerir una pausa.
 *
 * Cuenta solo el tiempo practicando de verdad: ni en pausa, ni con un panel abierto, ni
 * mirando el resultado. Mecanografiar mucho rato seguido cansa manos, muñecas y vista,
 * y más a quien tiene artrosis o temblor; pero decidir parar es de la persona, y
 * recordárselo a mitad de una línea le tapaba el teclado y la tecla que tocaba. Por eso
 * aquí solo se cuenta: la frase (`RecordatorioPausa.svelte`) espera al siguiente
 * resultado o a la siguiente pausa.
 */
export class Descanso {
  #ms = $state(0);

  /** `minutos` es la preferencia; 0 lo apaga. */
  toca(minutos: number): boolean {
    return minutos > 0 && this.#ms >= minutos * 60000;
  }

  /** Ya se ha dicho: la cuenta empieza de nuevo. */
  empezar(): void {
    this.#ms = 0;
  }

  /** Empieza a contar; devuelve cómo dejarlo. `pasoMs` solo se cambia en los tests. */
  contar(practicando: () => boolean, minutos: () => number, pasoMs = 5000): () => void {
    const id = setInterval(() => {
      if (practicando() && minutos() > 0 && !this.toca(minutos())) this.#ms += pasoMs;
    }, pasoMs);
    return () => clearInterval(id);
  }
}
