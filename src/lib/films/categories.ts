// Catégories = genres TMDB, mémorisés par titre dans `films_watchlist.genres`.
// Règles pures (aucun accès réseau ni base) : importable côté client et serveur.
import type { Genre } from "./types";

/** Valeur de `genres` quand TMDB n'a pas encore été interrogé pour ce titre (≠ `[]` : aucun genre connu). */
export type GenresTitre = number[] | null;

/** Section de la vue groupée pour les titres sans genre connu. */
export const SANS_CATEGORIE = 0;

/** Ramène une valeur venue de la base ou de TMDB à une liste d'ids de genre valides, sans doublon. */
export function nettoyerGenres(brut: unknown): number[] {
  if (!Array.isArray(brut)) return [];
  const vus = new Set<number>();
  for (const v of brut) {
    if (typeof v === "number" && Number.isInteger(v) && v > 0 && v < 1_000_000) vus.add(v);
  }
  return [...vus];
}

/** Lecture tolérante de la colonne (absente tant que la migration n'est pas appliquée). */
export function lireGenres(brut: unknown): GenresTitre {
  return Array.isArray(brut) ? nettoyerGenres(brut) : null;
}

type AvecGenres = { genres: GenresTitre };

/** Genres présents dans la liste, dans l'ordre de la liste officielle TMDB (alphabétique), avec leur effectif. */
export function genresDisponibles(films: readonly AvecGenres[], catalogue: readonly Genre[]): (Genre & { effectif: number })[] {
  const effectifs = new Map<number, number>();
  for (const f of films) for (const g of f.genres ?? []) effectifs.set(g, (effectifs.get(g) ?? 0) + 1);
  return catalogue.filter((g) => effectifs.has(g.id)).map((g) => ({ ...g, effectif: effectifs.get(g.id)! }));
}

/** Filtre en ET : le titre doit porter tous les genres choisis. Aucun choix : tout passe. */
export function filtrerParGenres<T extends AvecGenres>(films: readonly T[], choisis: readonly number[]): T[] {
  if (choisis.length === 0) return [...films];
  return films.filter((f) => !!f.genres && choisis.every((g) => f.genres!.includes(g)));
}

export type SectionCategorie<T> = { id: number; titre: string; films: T[] };

/** Une section par genre (alphabétique) ; un titre figure dans chacun de ses genres.
 * Les titres sans genre connu forment une dernière section « Sans catégorie ». */
export function grouperParGenre<T extends AvecGenres>(films: readonly T[], catalogue: readonly Genre[]): SectionCategorie<T>[] {
  const nomDe = new Map(catalogue.map((g) => [g.id, g.nom] as const));
  const parGenre = new Map<number, T[]>();
  const sans: T[] = [];
  for (const f of films) {
    // Un id absent du catalogue (genre retiré par TMDB) est ignoré plutôt que d'afficher un numéro.
    const connus = (f.genres ?? []).filter((g) => nomDe.has(g));
    if (connus.length === 0) sans.push(f);
    for (const g of connus) parGenre.set(g, [...(parGenre.get(g) ?? []), f]);
  }
  const sections = [...parGenre.entries()]
    .map(([id, liste]) => ({ id, titre: nomDe.get(id)!, films: liste }))
    .sort((a, b) => a.titre.localeCompare(b.titre, "fr"));
  if (sans.length > 0) sections.push({ id: SANS_CATEGORIE, titre: "Sans catégorie", films: sans });
  return sections;
}
