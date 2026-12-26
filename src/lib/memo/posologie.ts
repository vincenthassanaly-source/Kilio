import type { Concentration, LigneDose } from "./types";

const POIDS_MIN = 1;
const POIDS_MAX = 200;

/** « 14,5 » ou « 14.5 » → 14.5 ; `null` si ce n'est pas un nombre positif. */
export function lireNombre(texte: string): number | null {
  const propre = texte.trim().replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(propre)) return null;
  const n = Number(propre);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function lirePoids(texte: string): number | null {
  const n = lireNombre(texte);
  return n !== null && n >= POIDS_MIN && n <= POIDS_MAX ? n : null;
}

export function nombre(n: number, decimales = 1): string {
  return n.toLocaleString("fr-FR", { maximumFractionDigits: decimales });
}

/** « 8 à 12 kg », « à partir de 40 kg », « jusqu'à 8 kg », ou chaîne vide. */
export function tranche(ligne: Pick<LigneDose, "poids_min" | "poids_max">): string {
  const { poids_min: min, poids_max: max } = ligne;
  if (min !== null && max !== null) return `${nombre(min)} à ${nombre(max)} kg`;
  if (min !== null) return `à partir de ${nombre(min)} kg`;
  if (max !== null) return `jusqu'à ${nombre(max)} kg`;
  return "";
}

/** Bornes incluses : à la limite de deux tranches, les deux sont montrées, comme dans la source. */
export function concerne(ligne: Pick<LigneDose, "poids_min" | "poids_max">, poids: number): boolean {
  return (ligne.poids_min === null || poids >= ligne.poids_min) && (ligne.poids_max === null || poids <= ligne.poids_max);
}

function fourchette(bas: number, haut: number | null, unite: string): string {
  if (haut === null || nombre(haut) === nombre(bas)) return `${nombre(bas)} ${unite}`;
  return `${nombre(bas)} à ${nombre(haut)} ${unite}`;
}

/** La ligne telle qu'elle est écrite, sans poids. Sert aussi de réponse aux cartes. */
export function resumeDose(ligne: LigneDose): string {
  const morceaux: string[] = [];
  if (ligne.type === "fixe") {
    morceaux.push(ligne.dose);
    if (ligne.prises_par_jour) morceaux.push(`jusqu'à ${nombre(ligne.prises_par_jour)} fois par jour`);
  } else if (ligne.mg_par_kg !== null) {
    morceaux.push(fourchette(ligne.mg_par_kg, ligne.mg_par_kg_max, `mg/kg/${ligne.base === "jour" ? "jour" : "prise"}`));
    if (ligne.prises_par_jour) morceaux.push(`${nombre(ligne.prises_par_jour)} prise${ligne.prises_par_jour > 1 ? "s" : ""} par jour`);
  }
  if (ligne.max_mg_prise) morceaux.push(`max ${nombre(ligne.max_mg_prise)} mg par prise`);
  if (ligne.max_mg_jour) morceaux.push(`max ${nombre(ligne.max_mg_jour)} mg par jour`);
  if (ligne.note) morceaux.push(ligne.note);
  return morceaux.join(", ");
}

/** Les présentations buvables qui s'appliquent à cette ligne. */
export function presentationsDe(ligne: Pick<LigneDose, "libelle">, concentrations: Concentration[]): Concentration[] {
  return concentrations.filter((c) => !c.pour || c.pour === ligne.libelle);
}

export type Choix = { libelle: string; nom: string; condition: string; lignes: LigneDose[] };

/** Les boutons d'une fiche : un par libellé, la condition entre parenthèses à part. */
export function choixDe(lignes: LigneDose[]): Choix[] {
  const choix = new Map<string, Choix>();
  for (const ligne of lignes) {
    const existant = choix.get(ligne.libelle);
    if (existant) {
      existant.lignes.push(ligne);
      continue;
    }
    const [, nom = ligne.libelle, condition = ""] = ligne.libelle.match(/^(.+?)\s*\((.+)\)$/) ?? [];
    choix.set(ligne.libelle, { libelle: ligne.libelle, nom: nom || "Dose", condition, lignes: [ligne] });
  }
  return [...choix.values()];
}

/** « 1 suppositoire de 100 mg » → ["1", "suppo"] : le second gros chiffre quand il n'y a pas de mL. */
export function unites(dose: string): [string, string] | null {
  const m = dose.match(/^(\S+)\s+(suppositoire|sachet|comprimé|gélule)(s?)\b/i);
  if (!m) return null;
  const nom = m[2].toLowerCase() === "suppositoire" ? "suppo" : m[2].toLowerCase();
  return [m[1], `${nom}${m[3]}`];
}

export type Calcul = {
  /** « 210 mg » ou « 560 à 630 mg » ; `null` si le nombre de prises est inconnu. */
  parPrise: string | null;
  parJour: string | null;
  /** Une ligne par présentation buvable : « Suspension 500 mg/5 mL : 5,6 mL ». */
  volumes: string[];
  plafonne: boolean;
};

/** Dose d'une ligne pour un poids donné ; `null` s'il n'y a rien à calculer. */
export function calculer(ligne: LigneDose, poids: number, concentrations: Concentration[]): Calcul | null {
  let prise: [number, number] | null = null;
  let jour: [number, number] | null = null;
  let plafonne = false;
  const prises = ligne.prises_par_jour;

  const borner = (valeur: number, plafond: number | null) => {
    if (plafond !== null && valeur > plafond) {
      plafonne = true;
      return plafond;
    }
    return valeur;
  };

  if (ligne.type === "par_kg") {
    if (ligne.mg_par_kg === null) return null;
    const doses: [number, number] = [ligne.mg_par_kg * poids, (ligne.mg_par_kg_max ?? ligne.mg_par_kg) * poids];
    if (ligne.base === "jour") {
      jour = doses.map((d) => borner(d, ligne.max_mg_jour)) as [number, number];
      if (prises) prise = jour.map((d) => borner(d / prises, ligne.max_mg_prise)) as [number, number];
      // Un plafond par prise abaisse aussi le total de la journée.
      if (prise && prises) jour = prise.map((d) => d * prises) as [number, number];
    } else {
      prise = doses.map((d) => borner(d, ligne.max_mg_prise)) as [number, number];
      if (prises && ligne.max_mg_jour !== null) prise = prise.map((d) => borner(d, ligne.max_mg_jour! / prises)) as [number, number];
      if (prises) jour = prise.map((d) => d * prises) as [number, number];
    }
  } else {
    if (ligne.dose_mg === null) return null;
    prise = [ligne.dose_mg, ligne.dose_mg];
  }

  const texte = (d: [number, number] | null, unite: string) => (d ? fourchette(d[0], d[1], unite) : null);
  const volumes = prise
    ? presentationsDe(ligne, concentrations).map(
        (c) => `${c.nom} : ${fourchette((prise[0] * c.ml) / c.mg, (prise[1] * c.ml) / c.mg, "mL")}`
      )
    : [];

  return { parPrise: texte(prise, "mg"), parJour: texte(jour, "mg"), volumes, plafonne };
}
