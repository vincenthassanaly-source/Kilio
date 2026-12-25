import { normalizeSearch } from "@/lib/normalize";
import type { Tables } from "@/lib/supabase/types";

// Wishlist : fonctions pures (nettoyage de la saisie, prix, étiquettes,
// destinataire, filtre, tri). Aucune lecture en base ici : voir
// src/app/actions/wishlist.ts.

export type Envie = Tables<"wishlist_items">;

/** Ce que saisit Vincent : du texte, vide si non renseigné. */
export type EnvieSaisie = { nom: string; prix: string; etiquettes: string[]; pour: string };

export const ENVIE_VIDE: EnvieSaisie = { nom: "", prix: "", etiquettes: [], pour: "" };

export const LONGUEUR_MAX_NOM = 120;
export const LONGUEUR_MAX_ETIQUETTE = 40;
export const LONGUEUR_MAX_POUR = 40;
export const MAX_ETIQUETTES = 6;
export const PRIX_MAX = 1_000_000;

/** L'étiquette qui ouvre le champ « Pour » (reconnue sans tenir compte de la casse ni des accents). */
export const ETIQUETTE_CADEAUX = "Cadeaux";

export type Tri = "recents" | "prix";

/** Ce qui est écrit en base. */
type EnvieEnregistree = {
  nom: string;
  prix_estime: number | null;
  etiquettes: string[];
  pour: string | null;
};

type Nettoyage = { ok: true; valeur: EnvieEnregistree } | { ok: false; erreur: string };

const espaces = (texte: string) => texte.replace(/\s+/g, " ").trim();

/** Clé de comparaison d'une étiquette ou d'un nom : sans casse, accents ni espaces superflus. */
export function cleTexte(texte: string): string {
  return normalizeSearch(espaces(texte));
}

/** « 49,90 », « 49.9 » ou « 1 200 » → nombre ; `null` si vide ; `NaN` si illisible. */
export function lirePrix(texte: string): number | null {
  const propre = texte.replace(/[\s €]/g, "").replace(",", ".");
  if (propre === "") return null;
  if (!/^\d+(\.\d{1,2})?$/.test(propre)) return Number.NaN;
  return Number(propre);
}

/** Espaces nettoyés, vides retirées, doublons (même clé) fusionnés en gardant la première graphie. */
export function nettoyerEtiquettes(liste: readonly string[]): string[] {
  const vues = new Set<string>();
  const resultat: string[] = [];
  for (const brute of liste) {
    const etiquette = espaces(brute);
    const cle = cleTexte(etiquette);
    if (!cle || vues.has(cle)) continue;
    vues.add(cle);
    resultat.push(etiquette);
  }
  return resultat;
}

/**
 * Ajoute une étiquette tapée. Déjà connue (à la casse et aux accents près), elle
 * reprend sa graphie existante ; déjà portée ou vide, la liste ne change pas.
 */
export function ajouterEtiquette(etiquettes: readonly string[], texte: string, connues: readonly string[]): string[] {
  const existante = connues.find((c) => cleTexte(c) === cleTexte(texte));
  return nettoyerEtiquettes([...etiquettes, existante ?? texte]);
}

export function estCadeau(etiquettes: readonly string[]): boolean {
  const cible = cleTexte(ETIQUETTE_CADEAUX);
  return etiquettes.some((e) => cleTexte(e) === cible);
}

export function nettoyerEnvie(saisie: EnvieSaisie): Nettoyage {
  const nom = espaces(saisie.nom);
  if (!nom) return { ok: false, erreur: "Le nom est requis." };
  if (nom.length > LONGUEUR_MAX_NOM) {
    return { ok: false, erreur: `Le nom est trop long (${LONGUEUR_MAX_NOM} caractères au plus).` };
  }
  const prix = lirePrix(saisie.prix);
  if (prix !== null && (Number.isNaN(prix) || prix > PRIX_MAX)) {
    return { ok: false, erreur: "Le prix n'est pas valide. Écris un montant, par exemple 49,90." };
  }

  const etiquettes = nettoyerEtiquettes(saisie.etiquettes);
  if (etiquettes.length > MAX_ETIQUETTES) {
    return { ok: false, erreur: `Un article porte ${MAX_ETIQUETTES} étiquettes au plus.` };
  }
  if (etiquettes.some((e) => e.length > LONGUEUR_MAX_ETIQUETTE)) {
    return { ok: false, erreur: `Une étiquette est trop longue (${LONGUEUR_MAX_ETIQUETTE} caractères au plus).` };
  }

  // Le destinataire n'existe que pour un cadeau : sans l'étiquette, il est effacé.
  const pour = estCadeau(etiquettes) ? espaces(saisie.pour) : "";
  if (pour.length > LONGUEUR_MAX_POUR) {
    return { ok: false, erreur: `Le nom du destinataire est trop long (${LONGUEUR_MAX_POUR} caractères au plus).` };
  }

  return { ok: true, valeur: { nom, prix_estime: prix, etiquettes, pour: pour || null } };
}

/** Fiche → texte du formulaire (prix « 49,9 »). */
export function versSaisie(envie: Envie): EnvieSaisie {
  return {
    nom: envie.nom,
    prix: envie.prix_estime === null ? "" : String(envie.prix_estime).replace(".", ","),
    etiquettes: [...envie.etiquettes],
    pour: envie.pour ?? "",
  };
}

const FORMAT_EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function formaterPrix(prix: number): string {
  return FORMAT_EUROS.format(prix);
}

const ordreAlpha = (a: string, b: string) => a.localeCompare(b, "fr", { sensitivity: "base" });

/** Valeurs distinctes (même clé = même valeur, première graphie gardée), triées par ordre alphabétique. */
function distinctes(valeurs: readonly string[]): string[] {
  return nettoyerEtiquettes(valeurs).sort(ordreAlpha);
}

/** Étiquettes utilisées par au moins un article : pastilles de filtre et suggestions de saisie. */
export function etiquettesConnues(envies: readonly Envie[]): string[] {
  return distinctes(envies.flatMap((e) => e.etiquettes));
}

/** Destinataires de cadeaux déjà saisis : pastilles du second filtre et suggestions. */
export function destinatairesConnus(envies: readonly Envie[]): string[] {
  return distinctes(envies.flatMap((e) => (e.pour && estCadeau(e.etiquettes) ? [e.pour] : [])));
}

/** `etiquette` et `pour` vides : pas de filtre. Les deux se cumulent (et). */
export function filtrerEnvies(envies: readonly Envie[], etiquette: string, pour: string): Envie[] {
  const cleEtiquette = etiquette ? cleTexte(etiquette) : "";
  const clePour = pour ? cleTexte(pour) : "";
  return envies.filter((e) => {
    if (cleEtiquette && !e.etiquettes.some((x) => cleTexte(x) === cleEtiquette)) return false;
    if (clePour && cleTexte(e.pour ?? "") !== clePour) return false;
    return true;
  });
}

/**
 * « recents » : dernier ajouté en premier. « prix » : du moins cher au plus
 * cher, les articles sans prix à la fin (à égalité, le plus récent d'abord).
 */
export function trierEnvies(envies: readonly Envie[], tri: Tri): Envie[] {
  const recentD = (a: Envie, b: Envie) => b.created_at.localeCompare(a.created_at);
  return [...envies].sort((a, b) => {
    if (tri === "recents") return recentD(a, b);
    if (a.prix_estime === null && b.prix_estime === null) return recentD(a, b);
    if (a.prix_estime === null) return 1;
    if (b.prix_estime === null) return -1;
    return a.prix_estime - b.prix_estime || recentD(a, b);
  });
}
