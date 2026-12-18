import type { createAdminClient } from "@/lib/supabase/admin";

export type SupabaseClient = ReturnType<typeof createAdminClient>;


export const TACHE_IMAGES_BUCKET = "tache-images";
export const TACHE_IMAGE_MAX_DIMENSION = 1600;
export const TACHE_IMAGE_JPEG_QUALITY = 75;

// Chemin de stockage attendu : `${tacheId}/${uuid}.jpg`, sous
// `/storage/v1/object/public/tache-images/`. On extrait ce chemin depuis
// l'URL publique stockée en base pour pouvoir supprimer l'objet Storage
// correspondant (le chemin lui-même n'est pas persisté séparément).
export function extraireCheminStorage(url: string): string | null {
  const marqueur = `/${TACHE_IMAGES_BUCKET}/`;
  const index = url.indexOf(marqueur);
  if (index === -1) return null;
  return url.slice(index + marqueur.length);
}

// Taille des lots pour les requêtes `in (...)` et les suppressions Storage :
// évite des URL de requête démesurées quand une liste compte beaucoup de
// tâches.
const TAILLE_LOT = 100;

export function enLots<T>(elements: T[], taille = TAILLE_LOT): T[][] {
  const lots: T[][] = [];
  for (let i = 0; i < elements.length; i += taille) lots.push(elements.slice(i, i + taille));
  return lots;
}

// Supprime des objets du bucket par lots. Lève à la première erreur : les
// lots déjà traités restent supprimés (la suppression d'un objet absent est
// sans effet, l'opération est donc rejouable).
export async function supprimerObjetsStorage(supabase: SupabaseClient, chemins: string[]) {
  for (const lot of enLots(chemins)) {
    const { error } = await supabase.storage.from(TACHE_IMAGES_BUCKET).remove(lot);
    if (error) throw new Error(error.message);
  }
}

// Supprime du Storage toutes les images rattachées à ces tâches (avant leur
// suppression en base, qui n'emporte que les lignes par cascade). Lève en cas
// d'échec : l'appelant s'arrête alors AVANT toute suppression en base.
export async function supprimerImagesStorageDeTaches(supabase: SupabaseClient, tacheIds: string[]) {
  const chemins: string[] = [];
  for (const lot of enLots(tacheIds)) {
    const { data: images, error } = await supabase.from("tache_images").select("url").in("tache_id", lot);
    if (error) throw new Error(error.message);
    for (const image of images ?? []) {
      const chemin = extraireCheminStorage(image.url);
      if (chemin) chemins.push(chemin);
    }
  }
  await supprimerObjetsStorage(supabase, chemins);
}

// Supprime des images d'UNE tâche (fichier Storage puis ligne). Seules les
// images réellement rattachées à `tacheId` sont concernées : un id qui
// appartient à une autre tâche, ou qui n'existe plus, est ignoré. Le fichier
// est supprimé avant la ligne : en cas d'échec Storage la ligne reste et
// l'opération peut être rejouée.
export async function supprimerImagesDeTache(supabase: SupabaseClient, tacheId: string, imageIds: string[]) {
  if (imageIds.length === 0) return;

  const { data: images, error: fetchError } = await supabase
    .from("tache_images")
    .select("id, url")
    .eq("tache_id", tacheId)
    .in("id", imageIds);
  if (fetchError) throw new Error(fetchError.message);
  if (!images || images.length === 0) return;

  const chemins = images.map((i) => extraireCheminStorage(i.url)).filter((c): c is string => c !== null);
  await supprimerObjetsStorage(supabase, chemins);

  const { error } = await supabase
    .from("tache_images")
    .delete()
    .eq("tache_id", tacheId)
    .in(
      "id",
      images.map((i) => i.id)
    );
  if (error) throw new Error(error.message);
}
