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

type LigneFichier = {
  id?: string;
  url: string;
  fichier_type: "image" | "pdf";
  apercu_url: string | null;
  role: "recto" | "verso" | null;
};

type FichierRecu = { id: string | null; fichier: File; apercu: File | null; role: LigneFichier["role"] };

const VIOLATION_UNICITE = "23505";

function uuidOuNull(valeur: FormDataEntryValue | null): string | null {
  return typeof valeur === "string" && estUuid(valeur) ? valeur : null;
}

// Fichiers d'un envoi, recto et verso d'abord. Deux sources possibles :
// - "fichiers" (multiple) : sélecteur générique ;
// - "fichier_recto" / "fichier_verso" : emplacements dédiés, marqués via la
//   colonne `role` pour que l'affichage puisse les distinguer.
// `apercu:<champ>` : image de la 1re page d'un PDF, et `id:<champ>` : identifiant
// tiré sur le téléphone, gardé d'un essai à l'autre (voir envoyerFichiers). Pour
// le n-ième fichier non vide du sélecteur générique, <champ> vaut `fichiers:<n>`.
function fichiersRecus(formData: FormData): FichierRecu[] {
  const recu = (fichier: File, champ: string, role: LigneFichier["role"]): FichierRecu => ({
    id: uuidOuNull(formData.get(`id:${champ}`)),
    fichier,
    apercu: fichierOuNull(formData.get(`apercu:${champ}`)),
    role,
  });
  const recus: FichierRecu[] = [];
  for (const role of ["recto", "verso"] as const) {
    const fichier = fichierOuNull(formData.get(`fichier_${role}`));
    if (fichier) recus.push(recu(fichier, `fichier_${role}`, role));
  }
  const libres = formData.getAll("fichiers").filter((f): f is File => f instanceof File && f.size > 0);
  libres.forEach((fichier, index) => recus.push(recu(fichier, `fichiers:${index}`, null)));
  return recus;
}

/** Retire du stockage des fichiers envoyés mais finalement rattachés à aucun document. */
async function retirerEnvoisOrphelins(supabase: SupabaseClient, envois: Pick<LigneFichier, "url" | "apercu_url">[]) {
  const chemins = envois
    .flatMap((e) => [e.url, e.apercu_url])
    .map((u) => (u ? extraireCheminStorage(u) : null))
    .filter((c): c is string => c !== null);
  const erreur = await retirerObjetsStorage(supabase, DOCUMENTS_FICHIERS_BUCKET, chemins);
  if (erreur) console.error("retirerEnvoisOrphelins:", erreur.message);
}

/**
 * Envoie les fichiers reçus vers le stockage : tous, ou aucun. Un fichier déjà
 * enregistré par un essai précédent (même identifiant : la réponse s'était
 * perdue en route) n'est pas envoyé une seconde fois.
 */
async function envoyerFichiers(supabase: SupabaseClient, recus: FichierRecu[]): Promise<LigneFichier[]> {
  const ids = recus.map((r) => r.id).filter((id): id is string => id !== null);
  let deja = new Set<string>();
  if (ids.length > 0) {
    const { data, error } = await supabase.from("document_fichiers").select("id").in("id", ids);
    if (error) {
      console.error("envoyerFichiers:", error.message);
      throw new Error("Les fichiers n'ont pas pu être enregistrés. Réessaie.");
    }
    deja = new Set((data ?? []).map((f) => f.id));
  }

  const resultats = await Promise.allSettled(
    recus
      .filter((r) => r.id === null || !deja.has(r.id))
      .map(async ({ id, fichier, apercu, role }): Promise<LigneFichier> => ({
        ...(id ? { id } : {}),
        ...(await uploaderFichier(supabase, fichier, apercu)),
        role,
      }))
  );
  const envois = resultats.flatMap((r) => (r.status === "fulfilled" ? [r.value] : []));
  const echec = resultats.find((r) => r.status === "rejected");
  if (echec) {
    await retirerEnvoisOrphelins(supabase, envois);
    throw echec.reason;
  }
  return envois;
}

/** Rattache les fichiers envoyés au document, à la suite des siens, en une seule écriture. */
async function rattacherFichiers(supabase: SupabaseClient, documentId: string, envois: LigneFichier[]) {
  if (envois.length === 0) return;
  const { data: derniere } = await supabase
    .from("document_fichiers")
    .select("ordre")
    .eq("document_id", documentId)
    .order("ordre", { ascending: false })
    .limit(1)
    .maybeSingle();
  const ordreDepart = (derniere?.ordre ?? -1) + 1;

  const { error } = await supabase
    .from("document_fichiers")
    .insert(envois.map((envoi, index) => ({ ...envoi, document_id: documentId, ordre: ordreDepart + index })));
  if (!error) return;
  await retirerEnvoisOrphelins(supabase, envois);
  // Le même envoi, resté en route, vient d'aboutir : ses lignes sont déjà là.
  if (error.code === VIOLATION_UNICITE) return;
  console.error("rattacherFichiers:", error.message);
  throw new Error("Les fichiers n'ont pas pu être enregistrés. Réessaie.");
}

function messageErreurFichiers(err: unknown): string {
  return err instanceof Error ? err.message : "Erreur lors de l'envoi des fichiers.";
}

export async function deleteDocumentFichier(fichierId: string) {
  if (!estUuid(fichierId)) throw new Error("Fichier introuvable.");
  const supabase = createAdminClient();

  const { data: fichier, error: fetchError } = await supabase
    .from("document_fichiers")
    .select("url, apercu_url, document_id")
    .eq("id", fichierId)
    .maybeSingle();
  if (fetchError) throw new Error(fetchError.message);
  // Déjà supprimé (autre onglet, réponse perdue) : rien à refaire.
  if (!fichier) return;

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

  const { data: modifiees, error } = await supabase
    .from("document_fichiers")
    .update({ apercu_url: apercuUrl })
    .eq("id", fichierId)
    .is("apercu_url", null)
    .select("id");
  // Aperçu refusé, ou un autre onglet a été plus rapide : l'image ne sert à rien.
  if (error || (modifiees ?? []).length === 0) {
    await retirerEnvoisOrphelins(supabase, [{ url: apercuUrl, apercu_url: null }]);
  }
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
  if (error) {
    // Le document reste : ses fichiers aussi, sinon il pointerait dans le vide.
    console.error("retirerDocumentEtFichiers: document non supprimé", error);
    return;
  }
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

  const recus = fichiersRecus(formData);
  if (recus.length === 0) return { error: "Au moins un fichier (photo ou PDF) est requis." };

  // Les fichiers d'abord : tant qu'ils ne sont pas tous arrivés, aucun document
  // (sans fichier, ou avec le seul recto) n'apparaît dans la liste.
  let envois: LigneFichier[];
  try {
    envois = await envoyerFichiers(supabase, recus);
  } catch (err) {
    return { error: messageErreurFichiers(err) };
  }

  // Identifiant tiré sur le téléphone, gardé d'un essai à l'autre : si la réponse
  // du premier essai s'est perdue, le second retrouve le document au lieu d'en
  // créer un double.
  const brouillonId = uuidOuNull(formData.get("brouillon_id"));
  const { data: document, error } = await supabase
    .from("documents")
    .insert({ ...(brouillonId ? { id: brouillonId } : {}), ...parsed.value })
    .select("id")
    .single();

  const reprise = brouillonId !== null && error?.code === VIOLATION_UNICITE;
  if (error && !reprise) {
    console.error("createDocument:", error.message);
    await retirerEnvoisOrphelins(supabase, envois);
    return { error: "Le document n'a pas pu être enregistré. Réessaie." };
  }
  const id = reprise ? brouillonId : document!.id;

  if (reprise) {
    const { error: majError } = await supabase.from("documents").update(parsed.value).eq("id", id).select("id");
    if (majError) {
      console.error("createDocument (reprise):", majError.message);
      await retirerEnvoisOrphelins(supabase, envois);
      return { error: "Le document n'a pas pu être enregistré. Réessaie." };
    }
  }

  try {
    await rattacherFichiers(supabase, id, envois);
  } catch (err) {
    // Document créé à l'instant : sans nettoyage, il resterait sans fichier.
    if (!reprise) await retirerDocumentEtFichiers(supabase, id);
    return { error: messageErreurFichiers(err) };
  }

  planifierIndexation([id]);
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
    await rattacherFichiers(supabase, id, await envoyerFichiers(supabase, fichiersRecus(formData)));
  } catch (err) {
    // Le nom, la catégorie et les notes, eux, sont déjà enregistrés.
    revalidateDocumentsPaths(id);
    return { error: messageErreurFichiers(err) };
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
    if (error || !document) {
      await retirerEnvoisOrphelins(supabase, [uploade]);
      continue;
    }
    const { error: fichierError } = await supabase.from("document_fichiers").insert({
      document_id: document.id,
      url: uploade.url,
      fichier_type: uploade.fichier_type,
      apercu_url: uploade.apercu_url,
      ordre: 0,
    });
    if (fichierError) {
      await retirerDocumentEtFichiers(supabase, document.id);
      await retirerEnvoisOrphelins(supabase, [uploade]);
      continue;
    }
    crees += 1;
  }
  if (crees > 0) revalidateDocumentsPaths();
  return crees;
}

/**
 * Photo d'une capture de l'accueil, gardée en vrac (« À classer » → « Garder la
 * photo »). `id`, celui de la capture, sert au document et à son fichier : un nouvel
 * essai après une réponse perdue ne crée pas de doublon.
 */
export async function creerDocumentVracAvecId(id: string, nom: string, fichier: File): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Document introuvable.");
  const supabase = createAdminClient();
  try {
    const envois = await envoyerFichiers(supabase, [{ id, fichier, apercu: null, role: null }]);
    // Déjà enregistrée par un essai précédent.
    if (envois.length === 0) return ok();
    const { error } = await supabase.from("documents").insert({ id, nom: nom.trim().slice(0, NOM_MAX) || "Photo", en_vrac: true });
    // Doublon : un essai coupé avait créé le document, mais pas encore son fichier.
    if (error && error.code !== VIOLATION_UNICITE) {
      console.error("creerDocumentVracAvecId:", error.message);
      await retirerEnvoisOrphelins(supabase, envois);
      return fail("La photo n'a pas pu être gardée dans Documents. Réessaie.");
    }
    try {
      await rattacherFichiers(supabase, id, envois);
    } catch (err) {
      if (!error) await retirerDocumentEtFichiers(supabase, id);
      throw err;
    }
  } catch (err) {
    return fail(messageErreurFichiers(err));
  }
  revalidateDocumentsPaths();
  return ok();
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
