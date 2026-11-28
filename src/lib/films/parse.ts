// Lecture tolérante des réponses TMDB : l'API est externe, aucune forme n'est
// garantie. Chaque parseur renvoie `null` (ou une liste vide) plutôt que de lever.
import {
  REGION,
  anneeDepuisDate,
  type Disponibilite,
  type FicheFilm,
  type Film,
  type FilmListe,
  type Fournisseur,
  type Genre,
  type Media,
} from "./types";

type Objet = Record<string, unknown>;

function objet(valeur: unknown): Objet | null {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur) ? (valeur as Objet) : null;
}

function tableau(valeur: unknown): unknown[] {
  return Array.isArray(valeur) ? valeur : [];
}

function entier(valeur: unknown): number | null {
  return typeof valeur === "number" && Number.isInteger(valeur) && valeur > 0 ? valeur : null;
}

function texte(valeur: unknown): string {
  return typeof valeur === "string" ? valeur.trim() : "";
}

function cheminImage(valeur: unknown): string | null {
  return typeof valeur === "string" && valeur.startsWith("/") ? valeur : null;
}

export function parseFilm(brut: unknown): Film | null {
  const o = objet(brut);
  if (!o) return null;
  const id = entier(o.id);
  // Un film porte `title`/`release_date`, une série `name`/`first_air_date`.
  const titre = texte(o.title) || texte(o.original_title) || texte(o.name) || texte(o.original_name);
  if (id === null || !titre) return null;
  const note = typeof o.vote_average === "number" && o.vote_average > 0 ? o.vote_average : null;
  return {
    id,
    titre,
    annee: anneeDepuisDate(o.release_date) ?? anneeDepuisDate(o.first_air_date),
    affiche: cheminImage(o.poster_path),
    note,
    genreIds: tableau(o.genre_ids).flatMap((g) => {
      const n = entier(g);
      return n === null ? [] : [n];
    }),
    resume: texte(o.overview),
  };
}

function parseFournisseur(brut: unknown): Fournisseur | null {
  const o = objet(brut);
  if (!o) return null;
  const id = entier(o.provider_id);
  const nom = texte(o.provider_name);
  return id === null || !nom ? null : { id, nom, logo: cheminImage(o.logo_path) };
}

function parseFournisseurs(brut: unknown): Fournisseur[] {
  const vus = new Set<number>();
  return tableau(brut).flatMap((f) => {
    const p = parseFournisseur(f);
    if (!p || vus.has(p.id)) return [];
    vus.add(p.id);
    return [p];
  });
}

/** `watch/providers` d'un film : `{ results: { FR: { link, flatrate, rent, buy } } }`. */
export function parseDisponibilite(brut: unknown): Disponibilite {
  const regions = objet(objet(brut)?.results);
  const fr = objet(regions?.[REGION]);
  return {
    abonnement: parseFournisseurs(fr?.flatrate),
    location: parseFournisseurs(fr?.rent),
    achat: parseFournisseurs(fr?.buy),
    lien: typeof fr?.link === "string" && fr.link.startsWith("https://") ? fr.link : null,
  };
}

/** Durée d'un épisode : TMDB donne une liste (`episode_run_time`, souvent vide) ou, à défaut, les
 * durées du dernier épisode diffusé. On en prend la moyenne arrondie. */
function dureeEpisode(o: Objet): number | null {
  const durees = tableau(o.episode_run_time).flatMap((d) => {
    const n = entier(d);
    return n === null ? [] : [n];
  });
  if (durees.length > 0) return Math.round(durees.reduce((a, b) => a + b, 0) / durees.length);
  return entier(objet(o.last_episode_to_air)?.runtime);
}

/** Résultat de `/movie/{id}` ou `/tv/{id}` avec `append_to_response=watch/providers` (fiche complète). */
export function parseFiche(brut: unknown, media: Media = "film"): FicheFilm | null {
  const o = objet(brut);
  if (!o) return null;
  const base = parseFilm({ ...o, genre_ids: tableau(o.genres).map((g) => objet(g)?.id) });
  if (!base) return null;
  const serie = media === "serie";
  const dateBrute = serie ? o.first_air_date : o.release_date;
  return {
    ...base,
    dureeMin: serie ? dureeEpisode(o) : entier(o.runtime),
    saisons: serie ? entier(o.number_of_seasons) : null,
    dispo: parseDisponibilite(objet(o["watch/providers"])),
    genres: tableau(o.genres).flatMap((g) => {
      const nom = texte(objet(g)?.name);
      return nom ? [nom] : [];
    }),
    accroche: texte(o.tagline),
    dateSortie: typeof dateBrute === "string" && dateBrute ? dateBrute : null,
  };
}

export function ficheVersListe(fiche: FicheFilm): FilmListe {
  const { genres: _genres, accroche: _accroche, dateSortie: _dateSortie, saisons: _saisons, ...liste } = fiche;
  void _genres;
  void _accroche;
  void _dateSortie;
  void _saisons;
  return liste;
}

export function parseGenres(brut: unknown): Genre[] {
  return tableau(objet(brut)?.genres).flatMap((g) => {
    const o = objet(g);
    const id = entier(o?.id);
    const nom = texte(o?.name);
    return id === null || !nom ? [] : [{ id, nom }];
  });
}

/** Liste des fournisseurs FR (`/watch/providers/movie` ou `/tv`), les plus populaires d'abord. */
export function parseListeFournisseurs(brut: unknown): Fournisseur[] {
  const lignes = tableau(objet(brut)?.results).flatMap((r) => {
    const f = parseFournisseur(r);
    if (!f) return [];
    const priorite = objet(objet(r)?.display_priorities)?.[REGION];
    return [{ f, priorite: typeof priorite === "number" ? priorite : 9999 }];
  });
  lignes.sort((a, b) => a.priorite - b.priorite || a.f.nom.localeCompare(b.f.nom, "fr"));
  return lignes.map((l) => l.f);
}

export type PageFilms = { films: Film[]; page: number; totalPages: number };

/** Réponse paginée de `/search/{movie,tv}` ou `/discover/{movie,tv}`. */
export function parsePageFilms(brut: unknown): PageFilms {
  const o = objet(brut);
  return {
    films: tableau(o?.results).flatMap((r) => {
      const f = parseFilm(r);
      return f ? [f] : [];
    }),
    page: entier(o?.page) ?? 1,
    // TMDB plafonne la pagination à 500 pages.
    totalPages: Math.min(entier(o?.total_pages) ?? 1, 500),
  };
}
