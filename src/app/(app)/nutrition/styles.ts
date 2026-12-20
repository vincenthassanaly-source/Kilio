// Fragments de classes propres au module Nutrition.

/** Anneau de focus clavier du système (DESIGN.md : `focus-visible`, détaché du fond). */
export const anneauFocus =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

/**
 * Ligne de liste qui porte ses propres contrôles (repas du Carnet avec
 * « Supprimer », ingrédient ou étape avec « Modifier » / « Retirer », champs en
 * édition) : même gabarit que `cardTight`, mais sans `active:scale`, pour qu'un
 * tap sur un bouton ou un champ ne fasse pas trembler toute la carte (DESIGN.md,
 * « tuile qui contient ses propres contrôles »).
 */
export const ligneAvecControles = "rounded-row border border-line bg-surface p-3.5 shadow-card";

/**
 * Pastille de filtre (temps, calories des Recettes) : même grammaire que les
 * chips de filtre des Tâches et de la Pharmacie — 44 px, contour de contrôle
 * (≥ 3:1) au repos, actif plein en vert Kcal comme un segment.
 */
export function classePuce(actif: boolean): string {
  return `inline-flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-label font-semibold tabular-nums transition-[color,background-color,border-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.97] ${anneauFocus} ${
    actif ? "border-kcal bg-kcal text-on-kcal" : "border-control-border bg-surface text-ink hover:bg-surface-alt"
  }`;
}

/** Bouton « Réessayer » d'un chargement en échec dans une feuille. */
export const boutonReessayer = `min-h-11 rounded-xl border border-control-border px-3 text-small font-semibold text-ink transition-[background-color,opacity,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface-alt active:scale-[0.97] disabled:opacity-60 ${anneauFocus}`;
