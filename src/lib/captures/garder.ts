import { deleteCollectionItem, uploadCollectionPhotos } from "@/app/actions/collections";
import { creerDocumentVracAvecId, deleteDocument } from "@/app/actions/documents";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { TEXTE_PHOTO, type Capture, type PhotoGardee } from "./compute";
import { lirePhoto } from "./photo";
import type { ClientCaptures } from "./stockage";

// Copie de la photo d'une capture dans Documents ou Collection (serveur
// uniquement). Les règles de chaque module restent dans ses propres actions. La copie
// porte l'id de la capture : la refaire ne crée pas de doublon.

const formatDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });
const nomDocument = (c: Capture) => (c.texte === TEXTE_PHOTO ? `Photo du ${formatDate.format(new Date(c.creeLe))}` : c.texte);

export async function copierPhoto(
  supabase: ClientCaptures,
  capture: Capture,
  collectionId: string | null
): Promise<ActionResult<PhotoGardee>> {
  const { id } = capture;
  let nom = "";
  if (collectionId) {
    const { data, error } = await supabase.from("collections").select("nom").eq("id", collectionId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return fail("Cette collection n'existe plus.");
    nom = data.nom;
  }
  const fichier = new File([new Uint8Array(await lirePhoto(supabase, id))], `${id}.jpg`, { type: "image/jpeg" });

  if (!collectionId) {
    const r = await creerDocumentVracAvecId(id, nomDocument(capture), fichier);
    return r.ok ? ok({ module: "documents", id }) : r;
  }
  const envoi = new FormData();
  envoi.append("ids", id);
  envoi.append("photos", fichier);
  const r = await uploadCollectionPhotos(collectionId, envoi);
  if (!r.ok) return r;
  return r.data.length > 0 ? fail("L'envoi des photos a échoué. Réessaie.") : ok({ module: "collection", id, collectionId, nom });
}

/** Vrai si la copie est retirée (ou l'était déjà). */
export async function retirerCopie(gardee: PhotoGardee): Promise<boolean> {
  try {
    if (gardee.module === "documents") await deleteDocument(gardee.id);
    else await deleteCollectionItem(gardee.id);
    return true;
  } catch (err) {
    console.error(`retirerCopie (${gardee.module}):`, err instanceof Error ? err.message : err);
    return false;
  }
}
