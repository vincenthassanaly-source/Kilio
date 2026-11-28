import { FILTRES_VIDES, type FiltresFilms, type Media, type StatutFilm } from "@/lib/films/types";

export type OngletFilms = "decouvrir" | "liste";

type EtatFilms = { onglet: OngletFilms; sousOnglet: StatutFilm; saisie: string; filtres: FiltresFilms };

const ETAT_INITIAL: EtatFilms = { onglet: "decouvrir", sousOnglet: "a_voir", saisie: "", filtres: FILTRES_VIDES };

// Mémoire de l'écran le temps d'une session : en revenant d'une fiche, on retrouve
// l'onglet, la recherche et les filtres. Un état par type (les filtres d'une série ne
// s'appliquent pas aux films : durées et genres diffèrent). Portée du module : elle
// survit aux navigations côté client et repart de zéro au rechargement de l'app. Elle n'est
// lue que dans l'état initial de composants clients et écrite que depuis des
// effets ou des gestionnaires : le rendu serveur voit toujours les valeurs par défaut.
const etats: Record<Media, EtatFilms> = { film: ETAT_INITIAL, serie: ETAT_INITIAL };

export function lireEtatFilms(media: Media): EtatFilms {
  return etats[media];
}

export function memoriserEtatFilms(media: Media, partiel: Partial<EtatFilms>): void {
  etats[media] = { ...etats[media], ...partiel };
}
