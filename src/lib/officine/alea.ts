// Aléa déterministe du moteur Officine. Aucun `Math.random()` dans le
// moteur : toute décision tirée au hasard dérive d'une graine de partie, de la
// semaine et du module appelant. Même graine + mêmes clés = mêmes tirages, ce
// qui permet de rejouer une partie et de comparer deux stratégies à hasard égal.
//
// Principe des « flux » : on ne stocke aucun état aléatoire dans la partie.
// Chaque (graine, semaine, module, …) ouvre son propre flux indépendant, donc
// ajouter ou retirer un module ne décale jamais les tirages des autres.
// Module neutre (ni "use server" ni "use client").

export type Alea = {
  /** Flottant dans [0, 1). */
  suivant(): number;
  /** Entier dans [min, max], bornes incluses. */
  entier(min: number, max: number): number;
  bernoulli(probabilite: number): boolean;
  /** Loi normale (Box-Muller). */
  normale(moyenne: number, ecartType: number): number;
  /** Loi de Poisson (Knuth sous 30, approximation normale au-delà). */
  poisson(lambda: number): number;
  choixPondere<T>(elements: readonly T[], poids: readonly number[]): T;
};

/** Hachage de chaîne vers un entier 32 bits non signé (xmur3, un tour). */
export function hacher(texte: string): number {
  let h = 1779033703 ^ texte.length;
  for (let i = 0; i < texte.length; i++) {
    h = Math.imul(h ^ texte.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

function mulberry32(etatInitial: number): () => number {
  let a = etatInitial | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Flux pseudo-aléatoire à partir d'une graine entière 32 bits. */
export function creerAlea(graine: number): Alea {
  const prochain = mulberry32(graine);

  const normale = (moyenne: number, ecartType: number): number => {
    // 1 − u évite ln(0).
    const u1 = 1 - prochain();
    const u2 = prochain();
    return moyenne + ecartType * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  };

  return {
    suivant: prochain,
    entier(min, max) {
      if (!Number.isInteger(min) || !Number.isInteger(max) || min > max) throw new RangeError("Bornes invalides");
      return Math.floor(prochain() * (max - min + 1)) + min;
    },
    bernoulli(probabilite) {
      if (!(probabilite >= 0 && probabilite <= 1)) throw new RangeError("Probabilité hors [0, 1]");
      return prochain() < probabilite;
    },
    normale,
    poisson(lambda) {
      if (!(lambda >= 0) || !Number.isFinite(lambda)) throw new RangeError("Lambda invalide");
      if (lambda === 0) return 0;
      if (lambda >= 30) return Math.max(0, Math.round(normale(lambda, Math.sqrt(lambda))));
      const seuil = Math.exp(-lambda);
      let k = 0;
      let p = 1;
      do {
        k += 1;
        p *= prochain();
      } while (p > seuil);
      return k - 1;
    },
    choixPondere<T>(elements: readonly T[], poids: readonly number[]): T {
      if (elements.length === 0 || elements.length !== poids.length) throw new RangeError("Éléments et poids incohérents");
      if (poids.some((p) => !(p >= 0) || !Number.isFinite(p))) throw new RangeError("Poids invalide");
      const total = poids.reduce((a, b) => a + b, 0);
      if (total <= 0) throw new RangeError("La somme des poids doit être positive");
      let cible = prochain() * total;
      for (let i = 0; i < elements.length; i++) {
        cible -= poids[i];
        if (cible < 0) return elements[i];
      }
      return elements[elements.length - 1];
    },
  };
}

/**
 * Flux indépendant pour (graine, clés). La graine est l'entier de la partie
 * (< 2^53) ; les clés nomment l'usage : `flux(graine, semaine, "demande")`.
 */
export function flux(graine: number, ...cles: ReadonlyArray<string | number>): Alea {
  if (!Number.isSafeInteger(graine)) throw new RangeError("La graine doit être un entier");
  return creerAlea(hacher([graine, ...cles].join("|")));
}
