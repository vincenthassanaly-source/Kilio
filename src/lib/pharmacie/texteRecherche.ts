import { normalizeSearch } from "@/lib/normalize";

// Règles de recherche communes aux trois onglets (cours, référentiel, huiles).
// `normalizeSearch` (partagé) retire accents, casse et ligatures ; ici s'ajoute
// ce qui compte dans un cours de pharmacie : lettres grecques écrites en toutes
// lettres (« β-bloquant » = « bêtabloquant »), indices et exposants (« B₁₂ »),
// virgule ou point décimal.
const GRECQUES: Record<string, string> = {
  α: "alpha",
  β: "beta",
  γ: "gamma",
  δ: "delta",
  κ: "kappa",
  ω: "omega",
  μ: "u",
};

/** Texte tel qu'on le compare à une requête. */
export function texteCherchable(texte: string): string {
  return normalizeSearch(texte.normalize("NFKD"))
    .replace(/[αβγδκωμ]/g, (l) => GRECQUES[l])
    .replace(/(\d)\.(?=\d)/g, "$1,");
}

/** Mots d'un texte : la ponctuation sépare, sauf la virgule d'un nombre (« 0,5 »). */
export function motsDuTexte(texte: string): string[] {
  return texteCherchable(texte).match(/\d+(?:,\d+)+|[a-z0-9]+/g) ?? [];
}

/**
 * Mots cherchés. Apostrophes et traits d'union séparent : « l'hypertension »
 * trouvait seulement les textes écrits avec la même apostrophe, « anti-inflammatoire »
 * seulement ceux écrits avec un trait d'union. Les lettres seules sont ignorées.
 */
export function motsDeRequete(requete: string): string[] {
  return motsDuTexte(requete).filter((m) => m.length >= 2);
}

const UNITES = new Set(["mg", "ml", "ug", "mcg", "ui", "cp"]);

/** Dosage (« 1000 », « 0,5 », « 500mg », « mg ») : précise une recherche, ne la vide pas. */
export function estDosage(mot: string): boolean {
  return UNITES.has(mot) || /^\d+(?:,\d+)?(?:mg|g|ml|ug|mcg|ui)?$/.test(mot);
}
