"use client";

import { supprimerTranscription } from "@/app/actions/vidage";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";

/** Émis (avec `{ jour, texte }`) quand le texte supprimé revient : « Annuler », ou échec du serveur. */
export const EVENEMENT_TEXTE_RESTAURE = "kilio:journal-texte-restaure";

// Suppressions différées du texte du jour, par jour. Au niveau du module et non de l'écran : le
// minuteur de 6 s continue quand on quitte le Journal, donc l'écran rouvert entre-temps doit
// pouvoir l'annuler. Sinon une note ajoutée à ce moment-là partait avec l'ancien texte.
const enCours = new Map<string, { annuler: () => void }>();

export function suppressionTexteEnCours(jour: string): boolean {
  return enCours.has(jour);
}

/** À appeler avant tout ajout au texte du jour : la suppression emporterait aussi l'ajout. */
export function annulerSuppressionTexte(jour: string): void {
  enCours.get(jour)?.annuler();
}

export function supprimerTexteDuJour(jour: string, texte: string): void {
  const suppression = supprimerAvecAnnulation({
    texte: "Texte du jour supprimé",
    ariaLabel: "Annuler la suppression du texte du jour",
    restaurer: () => {
      enCours.delete(jour);
      window.dispatchEvent(new CustomEvent(EVENEMENT_TEXTE_RESTAURE, { detail: { jour, texte } }));
    },
    supprimer: () => supprimerTranscription(jour),
    erreur: "Le texte n'a pas pu être supprimé. Réessaie.",
    onSupprime: () => enCours.delete(jour),
  });
  enCours.set(jour, suppression);
}
