/** Comme `Promise.allSettled(items.map(fn))`, avec au plus `limite` appels en vol : une longue liste au cache
 * froid lancerait sinon une requête TMDB par titre d'un coup, au-delà de ce que l'API accepte par seconde. */
export async function reglerEnParallele<T, R>(items: readonly T[], limite: number, fn: (item: T) => Promise<R>): Promise<PromiseSettledResult<R>[]> {
  const resultats = new Array<PromiseSettledResult<R>>(items.length);
  let suivant = 0;
  async function ouvrier() {
    while (suivant < items.length) {
      const i = suivant++;
      try {
        resultats[i] = { status: "fulfilled", value: await fn(items[i]) };
      } catch (reason) {
        resultats[i] = { status: "rejected", reason };
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limite, items.length) }, ouvrier));
  return resultats;
}
