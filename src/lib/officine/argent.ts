// Montants du module Officine : toujours des centimes entiers (jamais des
// euros flottants). Une seule règle d'arrondi pour tout le moteur, pour que
// deux chemins de calcul ne divergent jamais d'un centime.
// Module neutre (ni "use server" ni "use client").

export type Centimes = number;

/**
 * Arrondi commercial au centime : la demi-unité s'éloigne de zéro
 * (0,5 → 1 ; −0,5 → −1). Le bruit flottant est neutralisé avant d'arrondir
 * (1,005 × 100 vaut 100,49999999999999 en flottant, soit 101 centimes ici).
 */
export function arrondir(valeur: number): number {
  if (!Number.isFinite(valeur)) throw new RangeError("Montant non fini");
  const net = Number(valeur.toPrecision(12));
  // `+ 0` convertit −0 en 0.
  return (net < 0 ? -Math.round(-net) : Math.round(net)) + 0;
}

export function eurosEnCentimes(euros: number): Centimes {
  return arrondir(euros * 100);
}

export function centimesEnEuros(centimes: Centimes): number {
  return centimes / 100;
}

export function estCentimes(valeur: unknown): valeur is Centimes {
  return typeof valeur === "number" && Number.isSafeInteger(valeur);
}

/** `montant × taux` (taux en décimal : 0,021 pour 2,1 %), arrondi au centime. */
export function appliquerTaux(montant: Centimes, taux: number): Centimes {
  return arrondir(montant * taux);
}

export function sommeCentimes(valeurs: readonly Centimes[]): Centimes {
  return valeurs.reduce((total, v) => total + v, 0);
}

/**
 * Répartit `montant` selon des poids sans perdre ni créer un centime : la
 * somme des parts vaut toujours `montant` (méthode du plus fort reste, égalité
 * départagée par l'indice le plus bas).
 */
export function repartir(montant: Centimes, poids: readonly number[]): Centimes[] {
  if (!Number.isSafeInteger(montant)) throw new RangeError("Le montant à répartir doit être un entier de centimes");
  if (poids.length === 0) throw new RangeError("Aucun poids");
  if (poids.some((p) => !(p >= 0) || !Number.isFinite(p))) throw new RangeError("Poids invalide");
  const total = poids.reduce((a, b) => a + b, 0);
  if (total <= 0) throw new RangeError("La somme des poids doit être positive");

  const signe = montant < 0 ? -1 : 1;
  const absolu = Math.abs(montant);
  const bruts = poids.map((p) => (absolu * p) / total);
  const parts = bruts.map((b) => Math.floor(b));
  const reste = absolu - parts.reduce((a, b) => a + b, 0);
  const ordre = bruts
    .map((b, i) => ({ i, fraction: b - Math.floor(b) }))
    .sort((a, b) => b.fraction - a.fraction || a.i - b.i);
  for (let k = 0; k < reste; k++) parts[ordre[k].i] += 1;
  return parts.map((p) => signe * p + 0);
}

const FORMAT_EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** « 1 234,56 € » (espaces insécables de l'Intl français). */
export function formaterEuros(centimes: Centimes): string {
  return FORMAT_EUROS.format(centimes / 100);
}
