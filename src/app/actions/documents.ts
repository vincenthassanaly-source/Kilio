"use server";

import { revalidatePath } from "next/cache";
import sharp from "sharp";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { detecterFormat } from "@/lib/documents/detecterFormat";
import { planifierIndexation } from "@/lib/documents/indexation";
import { CATEGORIE_MAX, CATEGORIES_PAR_DEFAUT, nomDepuisFichier } from "@/lib/documents/tri";
import {
  IMAGE_JPEG_QUALITY,
  LIMITE_PIXELS_ENTREE,
  compresserEtUploaderImage,
  extraireCheminStorage as extraireCheminStockageBucket,
  retirerObjetsStorage,
} from "@/lib/storage/objets";
import { createAdminClient } from "@/lib/supabase/admin";
import { estUuid } from "@/lib/uuid";
import type { Tables } from "@/lib/supabase/types";

export type DocumentFormState = { error: string | null };

const DOCUMENTS_FICHIERS_BUCKET = "documents-fichiers";

function revalidateDocumentsPaths(id?: string) {
  revalidatePath("/documents");
  if (id) revalidatePath(`/documents/${id}`);
}

type SupabaseClient = ReturnType<typeof createAdminClient>;

// Chemin de stockage attendu : `${uuid}.jpg` ou `${uuid}.pdf`, sous
// `/storage/v1/object/public/documents-fichiers/` (logique commune dans
// src/lib/storage/objets.ts).
function extraireCheminStorage(url: string): string | null {
  return extraireCheminStockageBucket(url, DOCUMENTS_FICHIERS_BUCKET);
}

type FichierUploade = { url: string; fichier_type: "image" | "pdf"; apercu_url: string | null };

const DOCUMENT_APERCU_MAX_DIMENSION = 640;

// Enregistre l'image d'aperçu (1re page d'un PDF, générée côté client) dans
// le bucket. Un aperçu est un plus : s'il est illisible ou si l'envoi échoue,
// on renvoie null et le PDF reste ajouté avec son icône, sans faire échouer
// toute l'opération.
async function uploaderApercu(supabase: SupabaseClient, apercu: File | null): Promise<string | null> {
  if (!apercu || apercu.size === 0) return null;
  try {
    const jpeg = await sharp(Buffer.from(await apercu.arrayBuffer()), { limitInputPixels: LIMITE_PIXELS_ENTREE })
      .resize(DOCUMENT_APERCU_MAX_DIMENSION, DOCUMENT_APERCU_MAX_DIMENSION, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: IMAGE_JPEG_QUALITY })
      .toBuffer();
    const chemin = `${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage
      .from(DOCUMENTS_FICHIERS_BUCKET)
      .upload(chemin, jpeg, { contentType: "image/jpeg" });
    if (error) return null;
    return supabase.storage.from(DOCUMENTS_FICHIERS_BUCKET).getPublicUrl(chemin).data.publicUrl;
  } catch {
    return null;
  }
}

function fichierOuNull(valeur: FormDataEntryValue | null): File | null {
  return valeur instanceof File && valeur.size > 0 ? valeur : null;
}

// Compresse les images (compresserEtUploaderImage, partagé avec
// collections.ts) ; les PDF sont uploadés tels quels, sharp ne les
// supportant pas. Le format est reconnu d'après le contenu si le type MIME
// est vide (voir detecterFormat). `apercu` : image de la 1re page d'un PDF.
async function uploaderFichier(
  supabase: SupabaseClient,
  fichier: File,
  apercu: File | null = null
): Promise<FichierUploade> {
  const buffer = Buffer.from(await fichier.arrayBuffer());
  const format = detecterFormat(fichier, buffer);

  if (format === "image") {
    let url: string;
    try {
      url = await compresserEtUploaderImage(supabase, DOCUMENTS_FICHIERS_BUCKET, buffer);
    } catch (err) {
      console.error("uploaderFichier (image):", err);
      // Comparé par nom : l'erreur vient de lib/storage/objets.ts (ImageIllisible).
      if (err instanceof Error && err.name === "ImageIllisible") {
        throw new Error(`« ${fichier.name} » est illisible : image abîmée ou format non pris en charge. Envoie-la en JPEG ou PNG.`);
      }
      throw new Error("L'image n'a pas pu être envoyée. Réessaie.");
    }
    return { url, fichier_type: "image", apercu_url: null };
  }

  if (format !== "pdf") {
    throw new Error("Format de fichier non supporté (image ou PDF uniquement).");
  }

  const chemin = `${crypto.randomUUID()}.pdf`;

  const { error: uploadError } = await supabase.storage
    .from(DOCUMENTS_FICHIERS_BUCKET)
    .upload(chemin, buffer, { contentType: "application/pdf" });
  if (uploadError) {
    console.error("uploaderFichier:", uploadError.message);
    throw new Error("Le fichier n'a pas pu être envoyé. Réessaie.");
  }

  const {
    data: { publicUrl },
  } = supabase.storage.from(DOCUMENTS_FICHIERS_BUCKET).getPublicUrl(chemin);

  return { url: publicUrl, fichier_type: "pdf", apercu_url: await uploaderApercu(supabase, apercu) };
}

// Retire du stockage des fichiers envoyés mais jamais rattachés à un document.
async function retirerUploades(supabase: SupabaseClient, uploades: FichierUploade[]) {
  const chemins = uploades
    .flatMap((u) => [u.url, u.apercu_url])
    .map((u) => (u ? extraireCheminStorage(u) : null))
    .filter((c): c is string => c !== null);
  if (chemins.length === 0) return;
  const erreur = await retirerObjetsStorage(supabase, DOCUMENTS_FICHIERS_BUCKET, chemins);
  if (erreur) console.error("retirerUploades: fichiers non supprimés", erreur);
}

// Tout ou rien : si un seul fichier est refusé, ceux déjà envoyés sont retirés.
async function uploaderTous(supabase: SupabaseClient, envois: Promise<FichierUploade>[]): Promise<FichierUploade[]> {
  const resultats = await Promise.allSettled(envois);
  const reussis = resultats.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const refus = resultats.find((r) => r.status === "rejected");
  if (refus) {
    await retirerUploades(supabase, reussis);
    throw refus.reason;
  }
  return reussis;
}

// Upload un ou plusieurs fichiers et insère une ligne document_fichiers par
// fichier — même pattern que uploadTacheImages dans
// src/app/actions/taches.ts. Deux sources possibles dans le formData :
// - "fichiers" (multiple) : sélecteur générique (étiquette type_champs
//   "standard" ou "periode_mensuelle").
// - "fichier_recto" / "fichier_verso" (un seul fichier chacun) : emplacements
//   dédiés pour une étiquette de type "recto_verso", marqués via la colonne
//   `role` pour que l'affichage puisse les distinguer.
// Ne fait rien si aucun fichier n'est fourni (cas normal en édition, la
// plupart des soumissions n'ajoutent pas de fichier).
async function uploadDocumentFichiers(documentId: string, formData: FormData) {
  const fichiers = formData.getAll("fichiers").filter((f): f is File => f instanceof File && f.size > 0);

  const rectoVerso: { role: "recto" | "verso"; fichier: File }[] = [];
  const rectoFichier = formData.get("fichier_recto");
  if (rectoFichier instanceof File && rectoFichier.size > 0) {
    rectoVerso.push({ role: "recto", fichier: rectoFichier });
  }
  const versoFichier = formData.get("fichier_verso");
  if (versoFichier instanceof File && versoFichier.size > 0) {
    rectoVerso.push({ role: "verso", fichier: versoFichier });
  }

  if (fichiers.length === 0 && rectoVerso.length === 0) return;

  const supabase = createAdminClient();

  const { data: derniere } = await supabase
    .from("document_fichiers")
    .select("ordre")
    .eq("document_id", documentId)
    .order("ordre", { ascending: false })
    .limit(1)
    .maybeSingle();

  const ordreDepart = (derniere?.ordre ?? -1) + 1;

  // Aperçus des PDF, générés côté client (voir DocumentForm) : un champ
  // `apercu:<champ>` par fichier recto/verso, `apercu:fichiers:<n>` pour le
  // n-ième fichier (hors fichiers vides) du sélecteur générique.
  if (rectoVerso.length > 0) {
    const uploades = await uploaderTous(
      supabase,
      rectoVerso.map(({ role, fichier }) =>
        uploaderFichier(supabase, fichier, fichierOuNull(formData.get(`apercu:fichier_${role}`)))
      )
    );

    const { error: insertError } = await supabase.from("document_fichiers").insert(
      uploades.map((uploade, index) => ({
        document_id: documentId,
        url: uploade.url,
        fichier_type: uploade.fichier_type,
        apercu_url: uploade.apercu_url,
        ordre: ordreDepart + index,
        role: rectoVerso[index].role,
      }))
    );
    if (insertError) {
      await retirerUploades(supabase, uploades);
      console.error("uploadDocumentFichiers:", insertError.message);
      throw new Error("Les fichiers n'ont pas pu être enregistrés. Réessaie.");
    }
  }

  const ordreFichiersDepart = ordreDepart + rectoVerso.length;

  if (fichiers.length > 0) {
    const uploades = await uploaderTous(
      supabase,
      fichiers.map((fichier, index) =>
        uploaderFichier(supabase, fichier, fichierOuNull(formData.get(`apercu:fichiers:${index}`)))
      )
    );

    const { error: insertError } = await supabase.from("document_fichiers").insert(
      uploades.map((uploade, index) => ({
        document_id: documentId,
        url: uploade.url,
        fichier_type: uploade.fichier_type,
        apercu_url: uploade.apercu_url,
        ordre: ordreFichiersDepart + index,
      }))
    );
    if (insertError) {
      await retirerUploades(supabase, uploades);
      console.error("uploadDocumentFichiers:", insertError.message);
      throw new Error("Les fichiers n'ont pas pu être enregistrés. Réessaie.");
    }
  }

  revalidateDocumentsPaths(documentId);
}

export async function deleteDocumentFichier(fichierId: string) {
  if (!estUuid(fichierId)) throw new Error("Fichier introuvable.");
  const supabase = createAdminClient();

  const { data: fichier, error: fetchError } = await supabase
    .from("document_fichiers")
    .select("url, apercu_url, document_id")
    .eq("id", fichierId)
    .single();
  if (fetchError) throw new Error(fetchError.message);

  const chemins = [fichier.url, fichier.apercu_url]
    .map((u) => (u ? extraireCheminStorage(u) : null))
    .filter((c): c is string => c !== null);
  const removeError = await retirerObjetsStorage(supabase, DOCUMENTS_FICHIERS_BUCKET, chemins);
  if (removeError) throw new Error(removeError.message);

  const { error } = await supabase.from("document_fichiers").delete().eq("id", fichierId);
  if (error) throw new Error(error.message);

  revalidateDocumentsPaths(fichier.document_id);
}

// Rattrapage : enregistre l'aperçu d'un PDF déjà stocké (ajouté avant la
// colonne `apercu_url`, ou dont le rendu avait échoué). Appelée depuis la
// liste, qui génère l'image côté client. Ne remplace jamais un aperçu
// existant (deux onglets ouverts : le second ne fait rien).
export async function enregistrerApercuPdf(fichierId: string, formData: FormData): Promise<ActionResult> {
  if (!estUuid(fichierId)) return fail("Fichier introuvable.");
  const apercu = fichierOuNull(formData.get("apercu"));
  if (!apercu) return fail("Aperçu manquant.");

  const supabase = createAdminClient();
  const { data: fichier, error: fetchError } = await supabase
    .from("document_fichiers")
    .select("fichier_type, apercu_url, document_id")
    .eq("id", fichierId)
    .maybeSingle();
  if (fetchError) {
    console.error("enregistrerApercuPdf:", fetchError.message);
    return fail("Impossible d'enregistrer l'aperçu.");
  }
  if (!fichier || fichier.fichier_type !== "pdf" || fichier.apercu_url) return ok();

  const apercuUrl = await uploaderApercu(supabase, apercu);
  if (!apercuUrl) return fail("Impossible d'enregistrer l'aperçu.");

  const { error } = await supabase
    .from("document_fichiers")
    .update({ apercu_url: apercuUrl })
    .eq("id", fichierId)
    .is("apercu_url", null);
  if (error) {
    console.error("enregistrerApercuPdf:", error.message);
    return fail("Impossible d'enregistrer l'aperçu.");
  }

  revalidateDocumentsPaths(fichier.document_id);
  return ok();
}

// Un document a un nom, une catégorie (table documents_categories), des
// fichiers et des notes. Les étiquettes, l'échéance et le « mois concerné »
// ont été retirés (voir scripts/migration-documents-suppression-etiquettes-
// echeance-2026-10-29.sql).
const NOM_MAX = 200;
const NOTES_MAX = 10_000;

type DocumentInput = {
  nom: string;
  categorie: string | null;
  notes: string | null;
};

type ParseResult = { ok: true; value: DocumentInput } | { ok: false; error: string };

function parseDocumentInput(formData: FormData): ParseResult {
  const nom = String(formData.get("nom") ?? "").trim();
  const categorie = String(formData.get("categorie") ?? "").trim();
  const notes = String(formData.get("notes") ?? "").trim();

  if (!nom) return { ok: false, error: "Le nom est requis." };
  if (nom.length > NOM_MAX) return { ok: false, error: `Le nom est trop long (${NOM_MAX} caractères au plus).` };
  if (notes.length > NOTES_MAX) return { ok: false, error: `Les notes sont trop longues (${NOTES_MAX} caractères au plus).` };
  if (categorie.length > CATEGORIE_MAX) return { ok: false, error: "Catégorie invalide." };

  return {
    ok: true,
    value: {
      nom,
      categorie: categorie || null,
      notes: notes || null,
    },
  };
}

// Les catégories sont gérables (table documents_categories) : une catégorie
// absente de la table est refusée, comme l'était une valeur hors de l'ancienne
// liste fixe. Un seul aller-retour, seulement quand une catégorie est choisie.
async function categorieInconnue(supabase: SupabaseClient, categorie: string | null): Promise<boolean> {
  if (!categorie) return false;
  const { data, error } = await supabase.from("documents_categories").select("id").eq("nom", categorie).maybeSingle();
  // Table absente (migration pas encore appliquée) : les catégories d'origine restent valides.
  if (error) return !(CATEGORIES_PAR_DEFAUT as readonly string[]).includes(categorie);
  return !data;
}

/** Supprime un document (fichiers en cascade) puis ses objets Storage, au mieux. */
async function retirerDocumentEtFichiers(supabase: ReturnType<typeof createAdminClient>, id: string) {
  const { data: fichiers } = await supabase.from("document_fichiers").select("url, apercu_url").eq("document_id", id);
  const chemins = (fichiers ?? [])
    .flatMap((f) => [f.url, f.apercu_url])
    .map((u) => (u ? extraireCheminStorage(u) : null))
    .filter((c): c is string => c !== null);

  const { error } = await supabase.from("documents").delete().eq("id", id);
  if (error) console.error("retirerDocumentEtFichiers: document non supprimé", error);
  const removeError = await retirerObjetsStorage(supabase, DOCUMENTS_FICHIERS_BUCKET, chemins);
  if (removeError) console.error("retirerDocumentEtFichiers: fichiers non supprimés", removeError);
  revalidateDocumentsPaths();
}

export async function createDocument(
  _prevState: DocumentFormState,
  formData: FormData
): Promise<DocumentFormState> {
  const parsed = parseDocumentInput(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = createAdminClient();
  if (await categorieInconnue(supabase, parsed.value.categorie)) return { error: "Catégorie invalide." };

  const fichiers = formData.getAll("fichiers").filter((f): f is File => f instanceof File && f.size > 0);
  const rectoOuVerso = [formData.get("fichier_recto"), formData.get("fichier_verso")].some(
    (f) => f instanceof File && f.size > 0
  );
  if (fichiers.length === 0 && !rectoOuVerso) {
    return { error: "Au moins un fichier (photo ou PDF) est requis." };
  }

  const { data: document, error } = await supabase
    .from("documents")
    .insert(parsed.value)
    .select("id")
    .single();

  if (error) {
    console.error("createDocument:", error.message);
    return { error: "Le document n'a pas pu être enregistré. Réessaie." };
  }

  try {
    await uploadDocumentFichiers(document.id, formData);
  } catch (err) {
    // Le document vient d'être créé : sans nettoyage, un nouvel essai en créerait
    // un second et celui-ci resterait sans fichier (ou avec le seul recto).
    await retirerDocumentEtFichiers(supabase, document.id);
    return { error: err instanceof Error ? err.message : "Erreur lors de l'envoi des fichiers." };
  }

  planifierIndexation([document.id]);
  revalidateDocumentsPaths();
  return { error: null };
}

export async function updateDocument(
  _prevState: DocumentFormState,
  formData: FormData
): Promise<DocumentFormState> {
  const id = String(formData.get("id") ?? "");
  if (!estUuid(id)) return { error: "Document introuvable." };

  const parsed = parseDocumentInput(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = createAdminClient();
  if (await categorieInconnue(supabase, parsed.value.categorie)) return { error: "Catégorie invalide." };

  const { data, error } = await supabase.from("documents").update(parsed.value).eq("id", id).select("id");
  if (error) {
    console.error("updateDocument:", error.message);
    return { error: "Le document n'a pas pu être enregistré. Réessaie." };
  }
  if (!data || data.length === 0) return { error: "Document introuvable." };

  try {
    await uploadDocumentFichiers(id, formData);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Erreur lors de l'envoi des fichiers." };
  }

  // Sans nouveau fichier, la signature n'a pas changé et l'indexation ne fait rien.
  planifierIndexation([id]);
  revalidateDocumentsPaths(id);
  return { error: null };
}

export async function deleteDocument(id: string) {
  if (!estUuid(id)) throw new Error("Document introuvable.");
  const supabase = createAdminClient();

  const { data: fichiers, error: fetchError } = await supabase
    .from("document_fichiers")
    .select("url, apercu_url")
    .eq("document_id", id);
  if (fetchError) throw new Error(fetchError.message);

  const chemins = (fichiers ?? [])
    .flatMap((f) => [f.url, f.apercu_url])
    .map((u) => (u ? extraireCheminStorage(u) : null))
    .filter((c): c is string => c !== null);
  const removeError = await retirerObjetsStorage(supabase, DOCUMENTS_FICHIERS_BUCKET, chemins);
  if (removeError) throw new Error(removeError.message);

  // document_fichiers est supprimé en cascade par la contrainte
  // `on delete cascade` (migration-documents-fichiers-multiples-2026-09-11.sql).
  const { error } = await supabase.from("documents").delete().eq("id", id);
  if (error) throw new Error(error.message);

  // Pas de `redirect()` : la suppression est différée (toast « Annuler »,
  // voir lib/actions/suppressionDifferee.ts) et part après le délai, parfois
  // depuis un autre écran. Un redirect ramènerait de force sur /documents ; c'est
  // l'écran de détail qui renvoie vers la liste au moment du geste.
  revalidateDocumentsPaths();
}

// Chemin de secours du partage Android (service worker absent, voir
// src/app/collection/partage/route.ts) : les fichiers arrivent directement
// dans la requête, sans passer par l'écran de choix. Chaque fichier devient un
// document « en vrac », nommé d'après le fichier, à trier plus tard. Un fichier
// de format inconnu est ignoré ; renvoie le nombre de documents créés.
export async function creerDocumentsVrac(fichiers: File[]): Promise<number> {
  const supabase = createAdminClient();
  let crees = 0;
  for (const fichier of fichiers) {
    let uploade: FichierUploade;
    try {
      uploade = await uploaderFichier(supabase, fichier);
    } catch {
      continue;
    }
    const { data: document, error } = await supabase
      .from("documents")
      .insert({ nom: nomDepuisFichier(fichier.name), en_vrac: true })
      .select("id")
      .single();
    if (error || !document) continue;
    const { error: fichierError } = await supabase.from("document_fichiers").insert({
      document_id: document.id,
      url: uploade.url,
      fichier_type: uploade.fichier_type,
      apercu_url: uploade.apercu_url,
      ordre: 0,
    });
    if (fichierError) {
      await retirerDocumentEtFichiers(supabase, document.id);
      continue;
    }
    crees += 1;
  }
  if (crees > 0) revalidateDocumentsPaths();
  return crees;
}

export type DocumentAvecFichiers = Tables<"documents"> & {
  fichiers: Tables<"document_fichiers">[];
};

const SELECT_DOCUMENT_AVEC_RELATIONS = "*, document_fichiers(*)";

function mapDocumentAvecRelations(
  row: Tables<"documents"> & { document_fichiers: Tables<"document_fichiers">[] }
): DocumentAvecFichiers {
  const { document_fichiers, ...document } = row;
  return { ...document, fichiers: document_fichiers };
}

export async function getDocuments(): Promise<DocumentAvecFichiers[]> {
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("documents")
    .select(SELECT_DOCUMENT_AVEC_RELATIONS)
    .order("created_at", { ascending: false })
    .order("ordre", { referencedTable: "document_fichiers", ascending: true });

  if (error) throw new Error(error.message);

  return (data ?? []).map(mapDocumentAvecRelations);
}

export async function getDocument(id: string): Promise<DocumentAvecFichiers | null> {
  if (!estUuid(id)) return null;
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("documents")
    .select(SELECT_DOCUMENT_AVEC_RELATIONS)
    .eq("id", id)
    .order("ordre", { referencedTable: "document_fichiers", ascending: true })
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;

  return mapDocumentAvecRelations(data);
}
