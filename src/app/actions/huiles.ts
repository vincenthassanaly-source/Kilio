"use server";

import { estUuid } from "@/lib/uuid";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllRows } from "@/lib/supabase/pagination";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { failServeur } from "@/lib/actions/erreur-serveur";
import { estUuid } from "@/lib/uuid";
import { genererCartesHuile, validerHuile, type CarteHuile, type HuileChamps, type HuilesSnapshot, type PharmaHuile } from "@/lib/pharmacie/huiles";

type Supabase = ReturnType<typeof createAdminClient>;

// Lecture unique des huiles essentielles (voir lib/pharmacie/huiles.ts).
export async function getHuilesSnapshot(): Promise<HuilesSnapshot> {
  const supabase = createAdminClient();
  const huiles = await fetchAllRows<PharmaHuile>((from, to) =>
    supabase.from("pharma_he_huiles").select("*").order("nom_fr").order("id").range(from, to)
  );
  return { huiles, genereLe: new Date().toISOString() };
}

// Les cartes d'une huile sont dérivées de sa fiche : on les resynchronise à
// chaque enregistrement. Une carte dont le texte change garde son état de
// répétition (échéance, facilité…) ; celle qui n'a plus lieu d'être disparaît.
function journaliserCartes(error: { message: string; code?: string }): true {
  console.error(`[synchroniserCartes] ${error.code ?? ""} ${error.message}`);
  return true;
}

// Retourne true en cas d'échec (détail journalisé côté serveur).
async function synchroniserCartes(supabase: Supabase, huileId: string, voulues: CarteHuile[]): Promise<boolean> {
  const { data, error } = await supabase
    .from("pharma_cartes")
    .select("id, he_type, question, reponse")
    .eq("huile_id", huileId);
  if (error) return journaliserCartes(error);

  const existantes = data ?? [];
  const parType = new Map(existantes.map((c) => [c.he_type, c]));
  const typesVoulus = new Set<string>(voulues.map((c) => c.he_type));

  const aSupprimer = existantes.filter((c) => !c.he_type || !typesVoulus.has(c.he_type)).map((c) => c.id);
  if (aSupprimer.length > 0) {
    const { error: errSuppr } = await supabase.from("pharma_cartes").delete().in("id", aSupprimer);
    if (errSuppr) return journaliserCartes(errSuppr);
  }

  const nouvelles = voulues.filter((c) => !parType.has(c.he_type)).map((c) => ({ ...c, huile_id: huileId }));
  if (nouvelles.length > 0) {
    const { error: errInsert } = await supabase.from("pharma_cartes").insert(nouvelles);
    if (errInsert) return journaliserCartes(errInsert);
  }

  for (const carte of voulues) {
    const courante = parType.get(carte.he_type);
    if (!courante || (courante.question === carte.question && courante.reponse === carte.reponse)) continue;
    const { error: errUpdate } = await supabase
      .from("pharma_cartes")
      .update({ question: carte.question, reponse: carte.reponse })
      .eq("id", courante.id);
    if (errUpdate) return journaliserCartes(errUpdate);
  }
  return false;
}

function rafraichir() {
  revalidatePath("/pharmacie/huiles-essentielles");
  revalidatePath("/pharmacie/revision");
}

export async function creerHuile(champs: HuileChamps): Promise<ActionResult<{ id: string; cartesEnEchec: boolean }>> {
  const validation = validerHuile(champs);
  if (!validation.ok) return fail(validation.erreur);

  const supabase = createAdminClient();
  const { data, error } = await supabase.from("pharma_he_huiles").insert(validation.huile).select("id").single();
  if (error) return failServeur("creerHuile", error, "Impossible de créer la fiche. Réessaie.");

  const erreurCartes = await synchroniserCartes(supabase, data.id, genererCartesHuile(validation.huile));
  rafraichir();
  // La fiche existe même si les cartes ont échoué : répondre par une erreur laisserait le
  // formulaire de création ouvert, et « réessayer » créerait la fiche une seconde fois.
  // L'enregistrer de nouveau (« Modifier la fiche ») recrée les cartes.
  return ok({ id: data.id, cartesEnEchec: erreurCartes });
}

export async function modifierHuile(id: string, champs: HuileChamps): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Huile introuvable.");
  const validation = validerHuile(champs);
  if (!validation.ok) return fail(validation.erreur);

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("pharma_he_huiles")
    .update({ ...validation.huile, updated_at: new Date().toISOString() })
    .eq("id", id)
    .select("id");
  if (error) return failServeur("modifierHuile", error, "Impossible d'enregistrer la fiche. Réessaie.");
  if (!data?.length) return fail("Cette huile n'existe plus : rien n'a été enregistré.");

  const erreurCartes = await synchroniserCartes(supabase, id, genererCartesHuile(validation.huile));
  rafraichir();
  if (erreurCartes) return fail(`Fiche enregistrée, mais les cartes de révision ont échoué. Réessaie.`);
  return ok();
}

// Les cartes de l'huile partent avec elle (ON DELETE CASCADE).
export async function supprimerHuile(id: string): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Huile introuvable.");
  const supabase = createAdminClient();
  const { error } = await supabase.from("pharma_he_huiles").delete().eq("id", id);
  if (error) return failServeur("supprimerHuile", error, "Impossible de supprimer la fiche. Réessaie.");

  rafraichir();
  return ok();
}
