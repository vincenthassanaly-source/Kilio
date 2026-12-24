"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllRows } from "@/lib/supabase/pagination";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { estUuid } from "@/lib/uuid";
import { estNoteRevision, prochainEtatCarte } from "@/lib/pharmacie/srs";
import type { PharmaRefSnapshot } from "@/lib/pharmacie/referentiel";
import type { PharmaCarte, PharmaChapitre, PharmaMatiere, PharmaNotion, PharmaSnapshot } from "@/lib/pharmacie/types";

// Lecture unique : arborescence + notions + cartes (voir lib/pharmacie/types.ts).
// Les écritures d'ajout passent par le skill `kilio-pharmacie-ajout` (chat),
// pas par l'app : ici seulement la révision, la correction et la suppression.
export async function getPharmacieSnapshot(): Promise<PharmaSnapshot> {
  const supabase = createAdminClient();

  const [matieres, chapitres, notions, cartes] = await Promise.all([
    fetchAllRows<PharmaMatiere>((from, to) =>
      supabase.from("pharma_matieres").select("*").order("ordre").order("nom").range(from, to)
    ),
    fetchAllRows<PharmaChapitre>((from, to) =>
      supabase.from("pharma_chapitres").select("*").order("ordre").order("nom").range(from, to)
    ),
    fetchAllRows<PharmaNotion>((from, to) =>
      supabase.from("pharma_notions").select("*").order("ordre").order("created_at").range(from, to)
    ),
    fetchAllRows<PharmaCarte>((from, to) =>
      supabase
        .from("pharma_cartes")
        .select("id, notion_id, molecule_id, question, reponse, echeance, intervalle_jours, facilite, repetitions, dernier_passage")
        .order("id")
        .range(from, to)
    ),
  ]);

  return { matieres, chapitres, notions, cartes, genereLe: new Date().toISOString() };
}

// Lève en cas d'échec (au lieu de retourner `fail`) : rejouée par la file
// hors ligne (lib/offline/queue.ts), qui s'appuie sur l'exception pour
// décider d'un rejeu. `quandISO` est l'instant réel de la réponse, pour
// qu'un rejeu tardif ne décale pas l'échéance.
export async function noterCarte(carteId: string, note: string, quandISO?: string): Promise<void> {
  if (!estUuid(carteId)) throw new Error("Carte invalide.");
  if (!estNoteRevision(note)) throw new Error("Note de révision invalide.");
  const quand = quandISO ? new Date(quandISO) : new Date();
  if (Number.isNaN(quand.getTime())) throw new Error("Date invalide.");

  const supabase = createAdminClient();
  const { data: carte, error } = await supabase
    .from("pharma_cartes")
    .select("intervalle_jours, facilite, repetitions, dernier_passage")
    .eq("id", carteId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  // Carte supprimée entre-temps (notion supprimée) : rien à noter.
  if (!carte) return;
  // Idempotence : une réponse déjà appliquée (réponse réseau perdue puis rejeu)
  // ou plus ancienne qu'une révision faite ailleurs ne doit pas avancer la
  // carte une seconde fois ni écraser un état plus récent.
  if (carte.dernier_passage && new Date(carte.dernier_passage).getTime() >= quand.getTime()) return;

  const suivant = prochainEtatCarte(carte, note, quand);
  const { error: updateError } = await supabase.from("pharma_cartes").update(suivant).eq("id", carteId);
  if (updateError) throw new Error(updateError.message);
}

// Bornes de saisie : l'id vient du client (non fiable) et une erreur Postgres brute ne doit jamais lui être renvoyée.
const TITRE_MAX = 200;
const CONTENU_MAX = 20000;
const PARTICULARITES_MAX = 5000;
const INDICATION_MAX = 300;

function echecEcriture(contexte: string, message: string, texte: string): ActionResult {
  console.error(`${contexte}:`, message);
  return fail(texte);
}

function nettoyerTags(brut: string[]): string[] {
  return [...new Set(brut.map((t) => t.trim().toLowerCase()).filter(Boolean))].slice(0, 12);
}

export async function modifierNotion(
  id: string,
  champs: { titre: string; contenu: string; tags: string[] }
): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Notion introuvable.");
  const titre = champs.titre.trim();
  const contenu = champs.contenu.trim();
  if (!titre) return fail("Le titre est requis.");
  if (!contenu) return fail("Le contenu est requis.");
  if (titre.length > TITRE_MAX) return fail(`Le titre est trop long (${TITRE_MAX} caractères au plus).`);
  if (contenu.length > CONTENU_MAX) return fail(`Le contenu est trop long (${CONTENU_MAX} caractères au plus).`);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("pharma_notions")
    .update({ titre, contenu, tags: nettoyerTags(champs.tags), updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) return echecEcriture("modifierNotion", error.message, "Impossible d'enregistrer la notion. Réessaie.");
  // Aucune ligne touchée : notion supprimée ou fusionnée entre-temps (depuis le chat). Ce n'est pas une erreur
  // pour Postgres, et l'écran annonçait « Notion enregistrée ».
  if (!data?.length) return fail("Cette notion n'existe plus : rien n'a été enregistré.");

  revalidatePath("/pharmacie");
  return ok();
}

export async function supprimerNotion(id: string): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Notion introuvable.");
  const supabase = createAdminClient();
  const { error } = await supabase.from("pharma_notions").delete().eq("id", id);
  if (error) return echecEcriture("supprimerNotion", error.message, "Impossible de supprimer la notion. Réessaie.");

  revalidatePath("/pharmacie");
  return ok();
}

// Lecture unique du référentiel médicaments (classes, molécules, spécialités,
// pathologies et protocoles). Les ajouts passent par le chat ; l'app permet
// de corriger les textes d'une molécule.
export async function getReferentielSnapshot(): Promise<PharmaRefSnapshot> {
  const supabase = createAdminClient();

  const [classes, molecules, specialites, pathologies, lignes, items] = await Promise.all([
    fetchAllRows<PharmaRefSnapshot["classes"][number]>((from, to) =>
      supabase.from("pharma_ref_classes").select("*").order("ordre").order("nom").range(from, to)
    ),
    fetchAllRows<PharmaRefSnapshot["molecules"][number]>((from, to) =>
      supabase.from("pharma_ref_molecules").select("*").order("dci").range(from, to)
    ),
    fetchAllRows<PharmaRefSnapshot["specialites"][number]>((from, to) =>
      supabase.from("pharma_ref_specialites").select("*").order("nom").range(from, to)
    ),
    fetchAllRows<PharmaRefSnapshot["pathologies"][number]>((from, to) =>
      supabase.from("pharma_ref_pathologies").select("*").order("ordre").order("nom").range(from, to)
    ),
    fetchAllRows<PharmaRefSnapshot["lignes"][number]>((from, to) =>
      supabase.from("pharma_ref_lignes").select("*").order("rang").order("id").range(from, to)
    ),
    fetchAllRows<PharmaRefSnapshot["items"][number]>((from, to) =>
      supabase.from("pharma_ref_ligne_items").select("*").order("ordre").order("id").range(from, to)
    ),
  ]);

  return { classes, molecules, specialites, pathologies, lignes, items, genereLe: new Date().toISOString() };
}

export async function modifierMolecule(
  id: string,
  champs: { indications: string[]; particularites: string }
): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Médicament introuvable.");
  const indications = [...new Set(champs.indications.map((i) => i.trim()).filter(Boolean))].slice(0, 20);
  if (indications.length === 0) return fail("Au moins une indication est requise.");
  if (indications.some((i) => i.length > INDICATION_MAX)) return fail(`Une indication est trop longue (${INDICATION_MAX} caractères au plus).`);
  const particularites = champs.particularites.trim();
  if (particularites.length > PARTICULARITES_MAX) return fail(`Les particularités sont trop longues (${PARTICULARITES_MAX} caractères au plus).`);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("pharma_ref_molecules")
    .update({ indications, particularites: particularites || null })
    .eq("id", id)
    .select("id");
  if (error) return echecEcriture("modifierMolecule", error.message, "Impossible d'enregistrer le médicament. Réessaie.");
  if (!data?.length) return fail("Ce médicament n'existe plus : rien n'a été enregistré.");

  revalidatePath("/pharmacie/referentiel");
  return ok();
}
