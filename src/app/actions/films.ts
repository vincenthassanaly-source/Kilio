"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { messageEchec } from "@/lib/gemini/analyse";
import { appelerGemini } from "@/lib/gemini/appel";
import { creerCacheCourt, empreinte } from "@/lib/gemini/cache-court";
import {
  SCHEMA_HUMEUR,
  construirePromptHumeur,
  criteresHumeur,
  criteresVides,
  libellesCompris,
  lireReponseHumeur,
  nettoyerEnvie,
  type CriteresHumeur,
} from "@/lib/films/humeur";
import { lireGenres, nettoyerGenres } from "@/lib/films/categories";
import { reglerEnParallele } from "@/lib/films/parallele";
import { ficheVersListe } from "@/lib/films/parse";
import { lireNote } from "@/lib/films/tri";
import {
  ErreurTmdb,
  MESSAGES_TMDB,
  criteresDecouverte,
  decouvrirEnCache,
  ficheEnCache,
  fournisseursEnCache,
  genresEnCache,
  recommandationsEnCache,
  rechercherEnCache,
} from "@/lib/films/tmdb";
import {
  CHEMIN_MEDIA,
  estMedia,
  estStatutFilm,
  nettoyerFiltres,
  passeFiltres,
  surMesPlateformes,
  type FicheFilm,
  type Film,
  type FilmChoisi,
  type FilmListe,
  type FilmWatchlist,
  type Fournisseur,
  type Genre,
  type Media,
  type StatutFilm,
} from "@/lib/films/types";
import {
  TITRES_SECTIONS,
  composerSections,
  composerSimilaires,
  criteresSuggestion,
  type IdSection,
  type SectionSuggestion,
} from "@/lib/films/suggestions";
import { createAdminClient } from "@/lib/supabase/admin";

const TITRE_MAX = 300;
const PAGE_MAX = 500;
/** Fiches TMDB demandées en même temps pour « Ma liste ». */
const FICHES_SIMULTANEES = 20;

export type ResultatRecherche = {
  films: FilmListe[];
  page: number;
  totalPages: number;
  /** Le filtre « sur mes plateformes » a bien été appliqué (il l'est seulement si des plateformes sont choisies). */
  plateformesAppliquees: boolean;
};

export type FicheEtStatut = { fiche: FicheFilm; statut: StatutFilm | null; mesPlateformes: number[] };

function messageErreur(err: unknown): string {
  if (err instanceof ErreurTmdb) return err.message;
  return MESSAGES_TMDB.indisponible;
}

// PGRST205 / 42P01 : la table n'existe pas (migration pas encore appliquée).
function messageBase(error: { code?: string; message: string }): string {
  if (error.code === "PGRST205" || error.code === "42P01") {
    return "Les tables du module Films n'existent pas encore : la migration scripts/migration-films-2026-11-27.sql reste à appliquer.";
  }
  // La colonne `genres` manque (migration des catégories pas encore appliquée).
  if ((error.code === "42703" || error.code === "PGRST204") && /note/.test(error.message)) {
    return "Le tri par note n'est pas encore prêt : la migration scripts/migration-note-2026-11-28.sql reste à appliquer.";
  }
  if ((error.code === "42703" || error.code === "PGRST204") && /genres/.test(error.message)) {
    return "Les catégories ne sont pas encore prêtes : la migration scripts/migration-genres-2026-11-28.sql reste à appliquer.";
  }
  // 42703 / PGRST204 : la colonne `media` manque (migration des séries pas encore appliquée).
  if (error.code === "42703" || error.code === "PGRST204") {
    return "Le module Séries n'est pas encore prêt : la migration scripts/migration-series-2026-11-28.sql reste à appliquer.";
  }
  return "La base de données ne répond pas. Réessaie dans un instant.";
}

function revalider(media: Media, id?: number) {
  revalidatePath(CHEMIN_MEDIA[media]);
  if (id !== undefined) revalidatePath(`${CHEMIN_MEDIA[media]}/${id}`);
}

const MEDIA_INVALIDE = "Type de contenu invalide.";

function idValide(valeur: unknown): valeur is number {
  return typeof valeur === "number" && Number.isInteger(valeur) && valeur > 0 && valeur < 1_000_000_000;
}

// --- Plateformes de l'utilisateur ---

async function lirePlateformes(): Promise<{ ok: true; data: Fournisseur[] } | { ok: false; error: string }> {
  const { data, error } = await createAdminClient()
    .from("films_plateformes")
    .select("fournisseur_id, nom, logo")
    .order("nom");
  if (error) return fail(messageBase(error));
  return ok(data.map((l) => ({ id: l.fournisseur_id, nom: l.nom, logo: l.logo })));
}

export async function getMesPlateformes(): Promise<ActionResult<Fournisseur[]>> {
  return lirePlateformes();
}

export async function definirPlateforme(fournisseur: Fournisseur, actif: boolean): Promise<ActionResult> {
  if (!idValide(fournisseur?.id) || typeof fournisseur.nom !== "string" || !fournisseur.nom.trim()) {
    return fail("Plateforme invalide.");
  }
  const supabase = createAdminClient();
  const { error } = actif
    ? await supabase.from("films_plateformes").upsert({
        fournisseur_id: fournisseur.id,
        nom: fournisseur.nom.trim().slice(0, 100),
        logo: typeof fournisseur.logo === "string" && fournisseur.logo.startsWith("/") ? fournisseur.logo.slice(0, 200) : null,
      })
    : await supabase.from("films_plateformes").delete().eq("fournisseur_id", fournisseur.id);
  if (error) return fail(messageBase(error));
  revalider("film");
  revalider("serie");
  return ok();
}

/** Toutes les plateformes de streaming présentes en France, les plus populaires d'abord. */
export async function getFournisseursFr(): Promise<ActionResult<Fournisseur[]>> {
  try {
    return ok(await fournisseursEnCache());
  } catch (err) {
    return fail(messageErreur(err));
  }
}

export async function getGenres(media: Media): Promise<ActionResult<Genre[]>> {
  if (!estMedia(media)) return fail(MEDIA_INVALIDE);
  try {
    return ok(await genresEnCache(media));
  } catch (err) {
    return fail(messageErreur(err));
  }
}

// --- Recherche ---

/** Complète un film de liste avec sa durée et ses plateformes (un appel TMDB mis en cache par film). */
async function enrichir(media: Media, films: Film[]): Promise<FilmListe[]> {
  const fiches = await Promise.allSettled(films.map((f) => ficheEnCache(media, f.id)));
  // Clé absente ou refusée : inutile de masquer, on remonte l'erreur à l'écran.
  for (const r of fiches) {
    if (r.status === "rejected" && r.reason instanceof ErreurTmdb && (r.reason.code === "cle_manquante" || r.reason.code === "cle_refusee")) {
      throw r.reason;
    }
  }
  return films.map((film, i) => {
    const r = fiches[i];
    const fiche = r.status === "fulfilled" ? r.value : null;
    return { ...film, dureeMin: fiche?.dureeMin ?? null, dispo: fiche?.dispo ?? null };
  });
}

export async function chercherFilms(media: Media, filtresBruts: unknown, pageBrute: number): Promise<ActionResult<ResultatRecherche>> {
  if (!estMedia(media)) return fail(MEDIA_INVALIDE);
  const filtres = nettoyerFiltres(filtresBruts, media);
  const page = idValide(pageBrute) ? Math.min(pageBrute, PAGE_MAX) : 1;

  const plateformes = await lirePlateformes();
  if (!plateformes.ok) return fail(plateformes.error);
  const mesIds = plateformes.data.map((p) => p.id);
  const appliquer = filtres.mesPlateformes && mesIds.length > 0;

  try {
    const resultat = filtres.requete
      ? await rechercherEnCache(media, filtres.requete, page)
      : await decouvrirEnCache(media, criteresDecouverte(filtres, appliquer ? mesIds : [], media), page);

    let films = await enrichir(media, resultat.films);
    if (filtres.requete) {
      // TMDB ne filtre pas une recherche par titre : on applique les filtres ici.
      films = films.filter((f) => passeFiltres(f, filtres));
      if (appliquer) {
        const ensemble = new Set(mesIds);
        films = films.filter((f) => surMesPlateformes(f.dispo, ensemble));
      }
    }
    return ok({ films, page: resultat.page, totalPages: resultat.totalPages, plateformesAppliquees: appliquer });
  } catch (err) {
    return fail(messageErreur(err));
  }
}

// --- Suggestions du moment ---

export type ResultatSuggestions = {
  sections: SectionSuggestion[];
  /** Faux tant qu'aucune plateforme n'est choisie : il n'y a alors rien à suggérer « sur tes plateformes ». */
  plateformesChoisies: boolean;
};

const ORDRE_SECTIONS: readonly IdSection[] = ["populaires", "recents"];

/** Films en abonnement sur les plateformes de l'utilisateur : les plus populaires, puis les sorties de
 * l'année. Les films déjà vus ne sont jamais proposés, et un film n'apparaît que dans une seule rangée. */
export async function getSuggestions(media: Media): Promise<ActionResult<ResultatSuggestions>> {
  if (!estMedia(media)) return fail(MEDIA_INVALIDE);
  const [plateformes, vus] = await Promise.all([
    lirePlateformes(),
    createAdminClient().from("films_watchlist").select("tmdb_id").eq("media", media).eq("statut", "vu"),
  ]);
  if (!plateformes.ok) return fail(plateformes.error);
  const ids = plateformes.data.map((p) => p.id);
  if (ids.length === 0) return ok({ sections: [], plateformesChoisies: false });

  if (vus.error) return fail(messageBase(vus.error));
  const exclus = new Set(vus.data.map((l) => l.tmdb_id));

  try {
    const maintenant = new Date();
    const pages = await Promise.all(
      ORDRE_SECTIONS.map((id) => decouvrirEnCache(media, criteresSuggestion(id, ids, maintenant, media), 1))
    );
    const sections = composerSections(
      ORDRE_SECTIONS.map((id, i) => ({ id, films: pages[i].films })),
      exclus
    );
    // On n'enrichit (un appel TMDB en cache par film) qu'après le tri et la troncature.
    const enrichies = await Promise.all(
      sections.map(async (s) => ({ id: s.id, titre: TITRES_SECTIONS[media][s.id], films: await enrichir(media, s.films) }))
    );
    return ok({ sections: enrichies, plateformesChoisies: true });
  } catch (err) {
    return fail(messageErreur(err));
  }
}

// --- Films similaires ---

const SIMILAIRES_CANDIDATS = 18;
const SIMILAIRES_MAX = 12;

/** « Dans le même esprit » : les recommandations TMDB d'un film, sans les films déjà vus, ceux qu'on peut
 * regarder sur ses plateformes d'abord (l'ordre de TMDB sert de départage). */
export async function getSimilaires(media: Media, id: number): Promise<ActionResult<FilmListe[]>> {
  if (!estMedia(media)) return fail(MEDIA_INVALIDE);
  if (!idValide(id)) return fail(MESSAGES_TMDB.introuvable);
  const [vus, plateformes] = await Promise.all([
    createAdminClient().from("films_watchlist").select("tmdb_id").eq("media", media).eq("statut", "vu"),
    lirePlateformes(),
  ]);
  if (vus.error) return fail(messageBase(vus.error));
  if (!plateformes.ok) return fail(plateformes.error);

  try {
    const page = await recommandationsEnCache(media, id);
    const candidats = composerSimilaires(page.films, id, new Set(vus.data.map((l) => l.tmdb_id)), SIMILAIRES_CANDIDATS);
    const mesIds = new Set(plateformes.data.map((p) => p.id));
    const enrichis = await enrichir(media, candidats);
    const tries = enrichis
      .map((film, rang) => ({ film, rang }))
      .sort((a, b) => Number(surMesPlateformes(b.film.dispo, mesIds)) - Number(surMesPlateformes(a.film.dispo, mesIds)) || a.rang - b.rang)
      .map((x) => x.film);
    return ok(tries.slice(0, SIMILAIRES_MAX));
  } catch (err) {
    return fail(messageErreur(err));
  }
}

// --- Recommandation par humeur ---

export type ResultatHumeur = {
  films: FilmListe[];
  /** Ce qui a été compris de l'envie, en clair (genres, époque, durée…). */
  compris: string[];
  /** Le filtre « sur mes plateformes » a été appliqué (seulement si des plateformes sont choisies). */
  plateformesAppliquees: boolean;
};

const GEMINI_HUMEUR_TIMEOUT_MS = 15_000;
const HUMEUR_FILMS_MAX = 15;
// Même envie, mêmes critères : on évite de rappeler Gemini (le quota gratuit est partagé avec le reste de l'app).
const cacheHumeur = creerCacheCourt<CriteresHumeur>(30 * 60_000, 50);

/** Gemini traduit l'envie en filtres (jamais en films) ; ces filtres sont validés puis confiés à TMDB, qui
 * fournit les films réels. Les films déjà vus ne sont pas proposés. */
export async function recommanderParHumeur(media: Media, envieBrute: unknown, surMesPlateformes: boolean): Promise<ActionResult<ResultatHumeur>> {
  if (!estMedia(media)) return fail(MEDIA_INVALIDE);
  const envie = nettoyerEnvie(envieBrute);
  if (!envie) return fail("Décris ton envie en quelques mots.");

  let genres: Genre[];
  try {
    genres = await genresEnCache(media);
  } catch (err) {
    return fail(messageErreur(err));
  }

  const cle = empreinte(`${media}:${envie.toLowerCase()}`);
  let criteres = cacheHumeur.lire(cle);
  if (!criteres) {
    const reponse = await appelerGemini({
      prompt: construirePromptHumeur(envie, genres, media),
      schema: SCHEMA_HUMEUR,
      timeoutMs: GEMINI_HUMEUR_TIMEOUT_MS,
      temperature: 0.2,
      etiquette: media === "serie" ? "humeur-series" : "humeur-films",
    });
    if (!reponse.ok) return fail(messageEchec(reponse, "L'IA n'a pas compris ton envie"));
    criteres = lireReponseHumeur(reponse.brut, new Set(genres.map((g) => g.id)), media);
    if (!criteres || criteresVides(criteres)) {
      return fail("Je n'ai pas su traduire cette envie en filtres. Précise un genre, une époque ou une durée.");
    }
    cacheHumeur.ecrire(cle, criteres);
  }

  const [plateformes, vus] = await Promise.all([
    lirePlateformes(),
    createAdminClient().from("films_watchlist").select("tmdb_id").eq("media", media).eq("statut", "vu"),
  ]);
  if (!plateformes.ok) return fail(plateformes.error);
  if (vus.error) return fail(messageBase(vus.error));
  const ids = plateformes.data.map((p) => p.id);
  const appliquer = surMesPlateformes && ids.length > 0;
  const exclus = new Set(vus.data.map((l) => l.tmdb_id));

  try {
    const page = await decouvrirEnCache(media, criteresHumeur(criteres, appliquer ? ids : [], media), 1);
    const candidats = page.films.filter((f) => !exclus.has(f.id)).slice(0, HUMEUR_FILMS_MAX);
    return ok({ films: await enrichir(media, candidats), compris: libellesCompris(criteres, genres), plateformesAppliquees: appliquer });
  } catch (err) {
    return fail(messageErreur(err));
  }
}

// --- Fiche ---

export async function getFiche(media: Media, id: number): Promise<ActionResult<FicheEtStatut>> {
  if (!estMedia(media)) return fail(MEDIA_INVALIDE);
  if (!idValide(id)) return fail(MESSAGES_TMDB.introuvable);
  const supabase = createAdminClient();
  const [ligne, plateformes] = await Promise.all([
    supabase.from("films_watchlist").select("statut").eq("media", media).eq("tmdb_id", id).maybeSingle(),
    lirePlateformes(),
  ]);
  if (ligne.error) return fail(messageBase(ligne.error));
  if (!plateformes.ok) return fail(plateformes.error);

  try {
    const fiche = await ficheEnCache(media, id);
    if (!fiche) return fail(MESSAGES_TMDB.introuvable);
    const statut = ligne.data && estStatutFilm(ligne.data.statut) ? ligne.data.statut : null;
    return ok({ fiche, statut, mesPlateformes: plateformes.data.map((p) => p.id) });
  } catch (err) {
    return fail(messageErreur(err));
  }
}

// --- Liste « à voir / vus » ---

export async function getWatchlist(media: Media): Promise<ActionResult<{ films: FilmWatchlist[]; mesPlateformes: number[] }>> {
  if (!estMedia(media)) return fail(MEDIA_INVALIDE);
  const supabase = createAdminClient();
  const [lignes, plateformes] = await Promise.all([
    supabase.from("films_watchlist").select("*").eq("media", media).order("created_at", { ascending: false }),
    lirePlateformes(),
  ]);
  if (lignes.error) return fail(messageBase(lignes.error));
  if (!plateformes.ok) return fail(plateformes.error);

  // Les plateformes ne servent que pour les films encore à voir ; TMDB en panne
  // ne doit jamais empêcher d'afficher sa propre liste.
  const fiches = await reglerEnParallele(lignes.data, FICHES_SIMULTANEES, async (l) =>
    l.statut === "a_voir" ? ficheEnCache(media, l.tmdb_id) : null
  );
  const films: FilmWatchlist[] = lignes.data.map((l, i) => {
    const r = fiches[i];
    const fiche = r.status === "fulfilled" ? r.value : null;
    return {
      id: l.tmdb_id,
      media,
      titre: l.titre,
      annee: l.annee,
      affiche: l.affiche,
      statut: estStatutFilm(l.statut) ? l.statut : "a_voir",
      ajouteLe: l.created_at,
      genres: lireGenres((l as { genres?: unknown }).genres),
      note: lireNote((l as { note?: unknown }).note),
      dispo: fiche ? ficheVersListe(fiche).dispo : null,
    };
  });
  return ok({ films, mesPlateformes: plateformes.data.map((p) => p.id) });
}

/** Statut de chaque film de la liste, par id TMDB : sert à marquer les résultats déjà ajoutés. */
export async function getStatutsFilms(media: Media): Promise<ActionResult<Record<number, StatutFilm>>> {
  if (!estMedia(media)) return fail(MEDIA_INVALIDE);
  const { data, error } = await createAdminClient().from("films_watchlist").select("tmdb_id, statut").eq("media", media);
  if (error) return fail(messageBase(error));
  const statuts: Record<number, StatutFilm> = {};
  for (const l of data) statuts[l.tmdb_id] = estStatutFilm(l.statut) ? l.statut : "a_voir";
  return ok(statuts);
}

/** Ce qu'une ligne retirée portait : de quoi la remettre à sa place exacte avec « Annuler ». */
export type LigneRetiree = { ajouteLe: string; vuLe: string | null };

function dateValide(valeur: unknown): valeur is string {
  return typeof valeur === "string" && valeur.length <= 40 && !Number.isNaN(Date.parse(valeur));
}

async function inserer(film: FilmChoisi, extra: { statut?: StatutFilm; vu_le?: string; created_at?: string } = {}): Promise<ActionResult<{ ajoute: boolean }>> {
  const titre = typeof film?.titre === "string" ? film.titre.trim().slice(0, TITRE_MAX) : "";
  if (!estMedia(film?.media) || !idValide(film?.id) || !titre) return fail("Titre invalide.");
  const annee = typeof film.annee === "number" && Number.isInteger(film.annee) && film.annee > 1800 && film.annee < 2200 ? film.annee : null;
  const affiche = typeof film.affiche === "string" && film.affiche.startsWith("/") ? film.affiche.slice(0, 200) : null;

  // Catégories et note viennent de TMDB (fiche en cache). Si TMDB ne répond pas, le titre est ajouté
  // quand même : `genres` et `note` restent NULL et le script de backfill le complétera.
  let genres: number[] | null = null;
  let note: number | null = null;
  try {
    const fiche = await ficheEnCache(film.media, film.id);
    if (fiche) {
      genres = nettoyerGenres(fiche.genreIds);
      note = lireNote(fiche.note);
    }
  } catch {
    genres = null;
    note = null;
  }

  // Un film déjà dans la liste garde son statut : on ne remet pas un film « vu » à « à voir ».
  const { data, error } = await createAdminClient()
    .from("films_watchlist")
    .upsert({ tmdb_id: film.id, media: film.media, titre, annee, affiche, genres, note, ...extra }, { onConflict: "tmdb_id,media", ignoreDuplicates: true })
    .select("tmdb_id");
  if (error) return fail(messageBase(error));
  revalider(film.media, film.id);
  // Seules les lignes réellement insérées reviennent.
  return ok({ ajoute: (data ?? []).length > 0 });
}

/** `ajoute` : faux si le titre était déjà dans la liste, à voir ou vu (rien n'a changé). */
export async function ajouterALaListe(film: FilmChoisi): Promise<ActionResult<{ ajoute: boolean }>> {
  return inserer(film);
}

export async function changerStatutFilm(media: Media, id: number, statut: StatutFilm): Promise<ActionResult> {
  if (!estMedia(media) || !idValide(id) || !estStatutFilm(statut)) return fail("Titre invalide.");
  const { data, error } = await createAdminClient()
    .from("films_watchlist")
    .update({ statut, vu_le: statut === "vu" ? new Date().toISOString() : null })
    .eq("media", media)
    .eq("tmdb_id", id)
    .select("tmdb_id");
  if (error) return fail(messageBase(error));
  // Retiré entre-temps (autre appareil) : sans ce contrôle, l'écran annoncerait une réussite sans effet.
  if (data.length === 0) return fail("Ce titre n'est plus dans ta liste.");
  revalider(media, id);
  return ok();
}

export async function retirerDeLaListe(media: Media, id: number): Promise<ActionResult<LigneRetiree | null>> {
  if (!estMedia(media) || !idValide(id)) return fail("Titre invalide.");
  const { data, error } = await createAdminClient()
    .from("films_watchlist")
    .delete()
    .eq("media", media)
    .eq("tmdb_id", id)
    .select("created_at, vu_le");
  if (error) return fail(messageBase(error));
  revalider(media, id);
  return ok(data.length > 0 ? { ajouteLe: data[0].created_at, vuLe: data[0].vu_le } : null);
}

/** Remet un titre retiré dans la liste avec son statut et ses dates d'origine (action « Annuler » du toast),
 * en une seule écriture : il retrouve sa place dans les tris « Recommandé » et « Ajout ». */
export async function restaurerDansLaListe(film: FilmChoisi, statut: StatutFilm, origine: LigneRetiree | null = null): Promise<ActionResult<{ ajoute: boolean }>> {
  if (!estStatutFilm(statut)) return fail("Titre invalide.");
  return inserer(film, {
    statut,
    ...(statut === "vu" ? { vu_le: dateValide(origine?.vuLe) ? origine.vuLe : new Date().toISOString() } : {}),
    ...(dateValide(origine?.ajouteLe) ? { created_at: origine.ajouteLe } : {}),
  });
}
