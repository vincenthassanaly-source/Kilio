// Tri de « Ma liste » : règles pures (aucun accès réseau ni base).
import { surMesPlateformes, type FilmWatchlist } from "./types";

export type CritereTri = "recommande" | "note" | "annee" | "ajout" | "titre";

export const CRITERES_TRI: readonly { value: CritereTri; label: string }[] = [
  { value: "recommande", label: "Recommandé" },
  { value: "note", label: "Note" },
  { value: "annee", label: "Année" },
  { value: "ajout", label: "Ajout" },
  { value: "titre", label: "A-Z" },
];

/** Réglage de tri d'un onglet : le critère et, par-dessus son sens naturel, l'inversion demandée. */
export type ReglageTri = { critere: CritereTri; inverse: boolean };

export const TRI_PAR_DEFAUT: ReglageTri = { critere: "recommande", inverse: false };

/** Le tri « Recommandé » n'a pas de sens inverse : seuls les autres critères s'inversent. */
export function estInversible(critere: CritereTri): boolean {
  return critere !== "recommande";
}

/** Toucher un critère : un autre critère prend son sens naturel ; le critère actif s'inverse. */
export function basculerTri(actuel: ReglageTri, critere: CritereTri): ReglageTri {
  if (critere !== actuel.critere) return { critere, inverse: false };
  return estInversible(critere) ? { critere, inverse: !actuel.inverse } : actuel;
}

/** Lecture tolérante de la colonne `note` (absente tant que la migration n'est pas appliquée). */
export function lireNote(brut: unknown): number | null {
  const n = typeof brut === "string" ? Number(brut) : brut;
  return typeof n === "number" && Number.isFinite(n) && n > 0 && n <= 10 ? Math.round(n * 10) / 10 : null;
}

/** Comparaison de deux titres sur un critère, dans son sens naturel (note et année : plus haut d'abord ;
 * ajout : plus récent d'abord ; titre : A à Z). `null` : donnée absente, traitée à part par l'appelant. */
function valeur(film: FilmWatchlist, critere: CritereTri): number | string | null {
  switch (critere) {
    case "note":
      return film.note;
    case "annee":
      return film.annee;
    case "ajout":
      return film.ajouteLe;
    case "titre":
      return film.titre;
    case "recommande":
      return null;
  }
}

const parAjoutRecent = (a: FilmWatchlist, b: FilmWatchlist) => (a.ajouteLe < b.ajouteLe ? 1 : a.ajouteLe > b.ajouteLe ? -1 : 0);

/**
 * Trie une copie de la liste.
 * - « Recommandé » : les titres dispo sur mes plateformes d'abord (onglet « À voir » seulement, `mesIds`
 *   vide ailleurs), puis les derniers ajouts.
 * - Autres critères : sens naturel, ou inverse. Une donnée absente (pas de note, pas d'année) passe toujours
 *   en dernier, quel que soit le sens ; à égalité, le dernier ajouté d'abord.
 */
export function trierFilms(films: readonly FilmWatchlist[], reglage: ReglageTri, mesIds: ReadonlySet<number>): FilmWatchlist[] {
  const { critere, inverse } = reglage;
  if (critere === "recommande") {
    return [...films].sort((a, b) => Number(surMesPlateformes(b.dispo, mesIds)) - Number(surMesPlateformes(a.dispo, mesIds)) || parAjoutRecent(a, b));
  }
  // Sens naturel : décroissant pour note, année et ajout ; croissant pour le titre.
  const naturelDecroissant = critere !== "titre";
  const signe = (naturelDecroissant ? -1 : 1) * (inverse ? -1 : 1);
  return [...films].sort((a, b) => {
    const va = valeur(a, critere);
    const vb = valeur(b, critere);
    if (va === null && vb === null) return parAjoutRecent(a, b);
    if (va === null) return 1;
    if (vb === null) return -1;
    const c = typeof va === "string" && typeof vb === "string" ? va.localeCompare(vb, "fr", { sensitivity: "base" }) : va < vb ? -1 : va > vb ? 1 : 0;
    return c !== 0 ? c * signe : parAjoutRecent(a, b);
  });
}
