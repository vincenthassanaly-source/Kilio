"use server";

import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { extraireCheminStorage, compresserEtUploaderImage, retirerObjetsStorage } from "@/lib/storage/objets";
import { createAdminClient } from "@/lib/supabase/admin";
import { estUuid } from "@/lib/uuid";
import { nettoyerEnvie, type Envie } from "@/lib/wishlist/envies";

// Wishlist (table wishlist_items et bucket wishlist-images, créés par
// scripts/migration-wishlist-2026-11-29.sql). Une seule liste, triée côté
// client. Le formulaire envoie un FormData : `nom`, `prix`, `etiquette` (une
// entrée par étiquette), `pour` (destinataire, gardé seulement avec l'étiquette
// « Cadeaux »), `photo` (fichier facultatif) et, à la modification,
// `retirer_photo` ("1"). Colonnes etiquettes et pour :
// scripts/migration-wishlist-etiquettes-2026-11-29.sql.

const BUCKET = "wishlist-images";
/** Garde-fou : le client compresse avant l'envoi, un fichier plus gros n'est pas une photo normale. */
const TAILLE_MAX_PHOTO_OCTETS = 8 * 1024 * 1024;

function revalidateWishlist() {
  revalidatePath("/wishlist");
}

function lireFormulaire(formData: FormData) {
  const nom = String(formData.get("nom") ?? "");
  const prix = String(formData.get("prix") ?? "");
  const etiquettes = formData.getAll("etiquette").map(String);
  const pour = String(formData.get("pour") ?? "");
  const photo = formData.get("photo");
  const fichier = photo instanceof File && photo.size > 0 ? photo : null;
  const retirerPhoto = formData.get("retirer_photo") === "1";
  // Identifiant choisi par le formulaire : renvoyer la même saisie après une coupure ne crée pas de doublon.
  const idSaisi = String(formData.get("id") ?? "");
  const id = estUuid(idSaisi) ? idSaisi : null;
  return { saisie: { nom, prix, etiquettes, pour }, fichier, retirerPhoto, id };
}

function erreurPhoto(fichier: File): string | null {
  if (!fichier.type.startsWith("image/")) return "Le fichier choisi n'est pas une image.";
  if (fichier.size > TAILLE_MAX_PHOTO_OCTETS) return "La photo est trop lourde. Choisis-en une plus légère.";
  return null;
}

async function retirerPhotoStockee(supabase: ReturnType<typeof createAdminClient>, url: string | null) {
  if (!url) return;
  const chemin = extraireCheminStorage(url, BUCKET);
  if (!chemin) return;
  const erreur = await retirerObjetsStorage(supabase, BUCKET, [chemin]);
  // Un fichier orphelin ne doit pas bloquer l'action : on le journalise seulement.
  if (erreur) console.error("wishlist: fichier non retiré du Storage:", erreur.message);
}

export async function getEnvies(): Promise<ActionResult<Envie[]>> {
  const supabase = createAdminClient();
  const { data, error } = await supabase.from("wishlist_items").select("*").order("created_at", { ascending: false });
  if (error) {
    console.error("getEnvies:", error.message);
    return fail("Impossible de charger la wishlist. Réessaie.");
  }
  return ok(data ?? []);
}

export async function creerEnvie(formData: FormData): Promise<ActionResult<Envie>> {
  const { saisie, fichier, id } = lireFormulaire(formData);
  const propre = nettoyerEnvie(saisie);
  if (!propre.ok) return fail(propre.erreur);
  if (fichier) {
    const refus = erreurPhoto(fichier);
    if (refus) return fail(refus);
  }

  const supabase = createAdminClient();
  let imageUrl: string | null = null;
  if (fichier) {
    try {
      imageUrl = await compresserEtUploaderImage(supabase, BUCKET, Buffer.from(await fichier.arrayBuffer()));
    } catch (e) {
      console.error("creerEnvie (photo):", e instanceof Error ? e.message : e);
      return fail("La photo n'a pas pu être envoyée. Réessaie.");
    }
  }

  const { data, error } = await supabase
    .from("wishlist_items")
    .insert({ ...(id ? { id } : {}), ...propre.valeur, image_url: imageUrl })
    .select("*")
    .single();
  if (error || !data) {
    await retirerPhotoStockee(supabase, imageUrl);
    // 23505 : le premier envoi avait abouti sans que la réponse arrive. On applique la saisie à cet article.
    if (id && error?.code === "23505") return modifierEnvie(id, formData);
    console.error("creerEnvie:", error?.message);
    return fail("L'article n'a pas pu être ajouté. Réessaie.");
  }
  revalidateWishlist();
  return ok(data);
}

export async function modifierEnvie(id: string, formData: FormData): Promise<ActionResult<Envie>> {
  if (!estUuid(id)) return fail("Article introuvable.");
  const { saisie, fichier, retirerPhoto } = lireFormulaire(formData);
  const propre = nettoyerEnvie(saisie);
  if (!propre.ok) return fail(propre.erreur);
  if (fichier) {
    const refus = erreurPhoto(fichier);
    if (refus) return fail(refus);
  }

  const supabase = createAdminClient();
  const { data: avant, error: erreurLecture } = await supabase
    .from("wishlist_items")
    .select("image_url")
    .eq("id", id)
    .maybeSingle();
  if (erreurLecture) {
    console.error("modifierEnvie (lecture):", erreurLecture.message);
    return fail("L'article n'a pas pu être enregistré. Réessaie.");
  }
  if (!avant) return fail("Article introuvable.");

  let imageUrl = avant.image_url;
  let nouvelleUrl: string | null = null;
  if (fichier) {
    try {
      nouvelleUrl = await compresserEtUploaderImage(supabase, BUCKET, Buffer.from(await fichier.arrayBuffer()));
    } catch (e) {
      console.error("modifierEnvie (photo):", e instanceof Error ? e.message : e);
      return fail("La photo n'a pas pu être envoyée. Réessaie.");
    }
    imageUrl = nouvelleUrl;
  } else if (retirerPhoto) {
    imageUrl = null;
  }

  const { data, error } = await supabase
    .from("wishlist_items")
    .update({ ...propre.valeur, image_url: imageUrl, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("*")
    .maybeSingle();
  if (error || !data) {
    if (error) console.error("modifierEnvie:", error.message);
    await retirerPhotoStockee(supabase, nouvelleUrl);
    return fail(error ? "L'article n'a pas pu être enregistré. Réessaie." : "Article introuvable.");
  }
  // L'ancienne photo n'est retirée qu'une fois la fiche à jour.
  if (avant.image_url && avant.image_url !== imageUrl) await retirerPhotoStockee(supabase, avant.image_url);
  revalidateWishlist();
  return ok(data);
}

export async function supprimerEnvie(id: string): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Article introuvable.");
  const supabase = createAdminClient();
  const { data: avant } = await supabase.from("wishlist_items").select("image_url").eq("id", id).maybeSingle();
  const { error } = await supabase.from("wishlist_items").delete().eq("id", id);
  if (error) {
    console.error("supprimerEnvie:", error.message);
    return fail("L'article n'a pas pu être supprimé. Réessaie.");
  }
  await retirerPhotoStockee(supabase, avant?.image_url ?? null);
  revalidateWishlist();
  return ok();
}
