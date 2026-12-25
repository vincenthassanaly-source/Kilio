import { appelerGemini, type AppelGemini } from "@/lib/gemini/appel";
import { aujourdhuiParis, heureParis } from "@/lib/date/paris";
import type { createAdminClient } from "@/lib/supabase/admin";
import { rolesConnus } from "@/lib/carnet-adresses/contacts";
import { trouverFilm } from "@/lib/films/trouver-tmdb";
import { nettoyerEtiquettes } from "@/lib/wishlist/envies";
import {
  construirePrompt,
  construirePromptPhoto,
  lireLegende,
  normaliserReponse,
  SCHEMA_PHOTO,
  SCHEMA_SAISIE,
  type ContexteSaisie,
  type ElementSaisie,
} from "@/lib/saisie/compute";

// Saisie en langage naturel : une phrase ou une photo devient des éléments PROPOSÉS (tâche,
// événement, note, courses, wishlist, film, contact). Rien n'est écrit ici (serveur uniquement).

const TIMEOUT_MS = 20_000;
const MAX_ESSAIS = 2;

// Plafond de débit par instance (best effort), pour protéger le quota gratuit
// partagé avec le Réveil, le tri de documents et le carnet.
const FENETRE_MS = 60_000;
const MAX_APPELS_PAR_FENETRE = 8;
let appelsRecents: number[] = [];

/** Vrai si le plafond de débit est atteint ; sinon compte l'appel qui va suivre. */
export function limiteSaisieAtteinte(maintenant: number = Date.now()): boolean {
  appelsRecents = appelsRecents.filter((t) => maintenant - t < FENETRE_MS);
  if (appelsRecents.length >= MAX_APPELS_PAR_FENETRE) return true;
  appelsRecents.push(maintenant);
  return false;
}

/** `legende` : ce que montre la photo, « » pour une phrase. */
export type Interpretation = { ok: true; elements: ElementSaisie[]; legende: string } | { ok: false; code: "quota" | "echec" };

/** Cherche sur TMDB le titre d'un film ou d'une série, pour que la carte montre lequel sera ajouté. */
async function completerFilm(e: ElementSaisie): Promise<ElementSaisie> {
  if (e.type !== "film") return e;
  const film = await trouverFilm(e.media, e.titre);
  return film ? { ...e, film, media: film.media } : e;
}

type Client = ReturnType<typeof createAdminClient>;

/**
 * `moment` : quand la phrase a été tapée ou la photo prise. « Demain » écrit hors
 * ligne lundi reste mardi, même analysé mercredi.
 */
async function lireContexte(supabase: Client, moment: Date): Promise<ContexteSaisie> {
  const [listesRes, tagsRes, enviesRes, contactsRes] = await Promise.all([
    supabase.from("listes_taches").select("id, nom").order("ordre", { ascending: true }),
    supabase.from("tags").select("id, nom").order("nom", { ascending: true }),
    supabase.from("wishlist_items").select("etiquettes"),
    supabase.from("contacts").select("role").not("role", "is", null),
  ]);
  return {
    aujourdhui: aujourdhuiParis(moment),
    heure: heureParis(moment),
    // Listes, tags, étiquettes et rôles ne sont qu'un confort : une erreur de lecture n'empêche pas la
    // suggestion (la liste par défaut est choisie au classement).
    listes: listesRes.error ? [] : (listesRes.data ?? []),
    tags: tagsRes.error ? [] : (tagsRes.data ?? []),
    etiquettes: enviesRes.error ? [] : nettoyerEtiquettes((enviesRes.data ?? []).flatMap((e) => e.etiquettes)),
    roles: contactsRes.error ? [] : rolesConnus(contactsRes.data ?? []),
  };
}

async function demander(
  appel: Pick<AppelGemini, "prompt" | "images" | "schema" | "etiquette">,
  contexte: ContexteSaisie
): Promise<Interpretation> {
  for (let essai = 1; essai <= MAX_ESSAIS; essai++) {
    // Le détail d'un échec est journalisé par `appelerGemini`.
    const resultat = await appelerGemini({ ...appel, timeoutMs: TIMEOUT_MS, temperature: 0 });
    if (!resultat.ok) {
      if (resultat.code === "quota") return { ok: false, code: "quota" };
      continue;
    }
    const elements = normaliserReponse(resultat.brut, contexte);
    if (elements !== null) {
      return { ok: true, elements: await Promise.all(elements.map(completerFilm)), legende: lireLegende(resultat.brut) };
    }
    console.error(`[${appel.etiquette}] réponse inattendue`);
  }
  return { ok: false, code: "echec" };
}

export async function interpreterPhrase(supabase: Client, phrase: string, moment: Date): Promise<Interpretation> {
  const contexte = await lireContexte(supabase, moment);
  return demander({ prompt: construirePrompt(phrase, contexte), schema: SCHEMA_SAISIE, etiquette: "saisie-naturelle" }, contexte);
}

export async function interpreterPhoto(
  supabase: Client,
  photo: { mimeType: string; data: string },
  moment: Date
): Promise<Interpretation> {
  const contexte = await lireContexte(supabase, moment);
  return demander({ prompt: construirePromptPhoto(contexte), images: [photo], schema: SCHEMA_PHOTO, etiquette: "saisie-photo" }, contexte);
}
