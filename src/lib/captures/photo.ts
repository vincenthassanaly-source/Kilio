import sharp from "sharp";
import { after } from "next/server";
import { detecterFormat } from "@/lib/documents/detecterFormat";
import { TAILLE_MAX_REQUETE_OCTETS } from "@/lib/images/compression";
import { LIMITE_PIXELS_ENTREE } from "@/lib/storage/objets";
import { createAdminClient } from "@/lib/supabase/admin";
import { TEXTE_PHOTO, type Capture } from "./compute";
import { dateSaisie, lireCapture, type ClientCaptures } from "./stockage";

// Photos des captures (serveur uniquement). Elles vivent dans un bucket PRIVÉ (une
// ordonnance peut y passer) : jamais d'URL publique, seulement des URL signées.

const BUCKET = "captures-photos";
const URL_SECONDES = 60 * 60;
/** Assez grand pour lire une ordonnance ou une carte de visite. */
const DIMENSION_MAX = 2048;
const QUALITE = 80;
/**
 * Une photo inutile n'est effacée qu'après ce délai : « Annuler » la retrouve
 * toujours, et un envoi en cours n'est jamais pris pour un orphelin.
 */
const DELAI_MENAGE_MS = 24 * 3_600_000;
const INTERVALLE_MENAGE_MS = 3_600_000;
const LOT_MENAGE = 100;

/** Un seul fichier par capture : renvoyer la photo le remplace, sans doublon. */
const cheminPhoto = (id: string) => `${id}.jpg`;

/** Pose les URL signées des photos. Stockage muet : la capture reste, sans vignette. */
export async function signerPhotos(supabase: ClientCaptures, captures: Capture[]): Promise<Capture[]> {
  const chemins = captures.filter((c) => c.photo).map((c) => cheminPhoto(c.id));
  if (chemins.length === 0) return captures;
  const urls = new Map<string, string>();
  try {
    const { data } = await supabase.storage.from(BUCKET).createSignedUrls(chemins, URL_SECONDES);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  } catch (err) {
    console.error("[captures] photos sans URL :", err instanceof Error ? err.message : err);
  }
  return captures.map((c) => (c.photo ? { ...c, photo: { ...c.photo, url: urls.get(cheminPhoto(c.id)) ?? null } } : c));
}

export async function signerPhoto(supabase: ClientCaptures, capture: Capture): Promise<Capture> {
  return (await signerPhotos(supabase, [capture]))[0];
}

/** Contenu de la photo (JPEG). Lève si le stockage ne la rend pas. */
export async function lirePhoto(supabase: ClientCaptures, id: string): Promise<Buffer> {
  const { data, error } = await supabase.storage.from(BUCKET).download(cheminPhoto(id));
  if (error || !data) throw new Error(error?.message ?? "photo absente du stockage");
  return Buffer.from(await data.arrayBuffer());
}

export type RefusPhoto = "lourde" | "format";

/** Image redressée, réduite et sans métadonnées (position GPS comprise), ou la raison du refus. */
async function preparer(fichier: File): Promise<Buffer | RefusPhoto> {
  if (fichier.size === 0) return "format";
  if (fichier.size > TAILLE_MAX_REQUETE_OCTETS) return "lourde";
  const octets = Buffer.from(await fichier.arrayBuffer());
  // D'après le contenu : le type annoncé vient du téléphone.
  if (detecterFormat({ type: "" }, octets) !== "image") return "format";
  try {
    return await sharp(octets, { limitInputPixels: LIMITE_PIXELS_ENTREE })
      .rotate()
      .resize(DIMENSION_MAX, DIMENSION_MAX, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: QUALITE })
      .toBuffer();
  } catch {
    return "format";
  }
}

/**
 * Enregistre une capture photo. Rejouable, comme `creerCapture` : une capture déjà
 * reçue n'est jamais réécrite. Le fichier part avant la ligne : une capture affichée a
 * toujours sa photo. Lève si la base ou le stockage ne répond pas (ou n'a pas encore la
 * migration), pour que le téléphone la garde.
 */
export async function enregistrerPhoto(
  supabase: ClientCaptures,
  id: string,
  fichier: File,
  creeLe: string
): Promise<Capture | RefusPhoto> {
  const deja = await lireCapture(supabase, id);
  if (deja) return deja;
  const jpeg = await preparer(fichier);
  if (typeof jpeg === "string") return jpeg;

  const chemin = cheminPhoto(id);
  const { error: envoi } = await supabase.storage.from(BUCKET).upload(chemin, jpeg, { contentType: "image/jpeg", upsert: true });
  if (envoi) throw new Error(envoi.message);
  // Ligne refusée : le fichier reste, le prochain essai le remplace (sinon, voir `faireMenage`).
  const { error } = await supabase
    .from("captures")
    .upsert({ id, texte: TEXTE_PHOTO, created_at: dateSaisie(creeLe), photo_path: chemin }, { onConflict: "id", ignoreDuplicates: true });
  if (error) throw new Error(error.message);
  const capture = await lireCapture(supabase, id);
  if (!capture) throw new Error("Capture introuvable après son enregistrement.");
  return capture;
}

/** Capture supprimée : sa photo aussi. En cas d'échec, `faireMenage` la rattrape. */
export async function effacerPhoto(supabase: ClientCaptures, id: string) {
  const { error } = await supabase.storage.from(BUCKET).remove([cheminPhoto(id)]);
  if (error) console.error("[captures] photo pas encore effacée :", error.message);
}

/**
 * Efface les photos qui ne servent plus : capture entièrement classée, ou supprimée.
 * Part des fichiers et non des lignes, donc aucun orphelin ne lui échappe (envoi
 * coupé avant l'enregistrement, effacement raté). Ne touche jamais une capture à
 * classer, ni quoi que ce soit de moins de 24 h.
 */
export async function faireMenage(supabase: ClientCaptures, maintenant: number = Date.now()): Promise<number> {
  const limite = new Date(maintenant - DELAI_MENAGE_MS).toISOString();
  const { data: fichiers, error } = await supabase.storage
    .from(BUCKET)
    .list("", { limit: 1000, sortBy: { column: "created_at", order: "asc" } });
  if (error || !fichiers) return 0;
  const anciens = fichiers.flatMap((f) => {
    const date = Date.parse(f.updated_at ?? f.created_at ?? "");
    return f.name.endsWith(".jpg") && date < Date.parse(limite) ? [f.name.slice(0, -".jpg".length)] : [];
  });

  let effacees = 0;
  // Par lots : les ids voyagent dans l'adresse de la requête.
  for (let i = 0; i < anciens.length; i += LOT_MENAGE) {
    const ids = anciens.slice(i, i + LOT_MENAGE);
    // Détache d'abord, sous condition : une capture rouverte entre-temps garde sa photo.
    const { error: detachement } = await supabase
      .from("captures")
      .update({ photo_path: null })
      .in("id", ids)
      .lt("classee_le", limite);
    if (detachement) throw new Error(detachement.message);
    const { data: utilisees, error: lecture } = await supabase.from("captures").select("id").in("id", ids).not("photo_path", "is", null);
    // Sans réponse sûre, on n'efface rien.
    if (lecture || !utilisees) throw new Error(lecture?.message ?? "captures illisibles");
    const gardes = new Set(utilisees.map((c) => c.id));
    const inutiles = ids.filter((id) => !gardes.has(id)).map(cheminPhoto);
    if (inutiles.length === 0) continue;
    const { error: effacement } = await supabase.storage.from(BUCKET).remove(inutiles);
    if (effacement) throw new Error(effacement.message);
    effacees += inutiles.length;
  }
  return effacees;
}

let dernierMenage = 0;

/** Ménage après la réponse, une fois par heure au plus : l'accueil est ouvert tous les jours. */
export function planifierMenage() {
  if (Date.now() - dernierMenage < INTERVALLE_MENAGE_MS) return;
  try {
    after(async () => {
      try {
        await faireMenage(createAdminClient());
      } catch (err) {
        console.error("[captures] ménage des photos :", err instanceof Error ? err.message : err);
      }
    });
    dernierMenage = Date.now();
  } catch {
    // Hors d'une requête (tests) : rien à planifier.
  }
}
