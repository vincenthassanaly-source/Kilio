"use server";

import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllRows } from "@/lib/supabase/pagination";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { estUuid } from "@/lib/uuid";
import { nettoyerFiche } from "@/lib/memo/saisie";
import { estNoteRevision, prochainEtatCarte } from "@/lib/memo/srs";
import type { Tables } from "@/lib/supabase/types";
import type { Fiche, FicheSaisie, MemoSnapshot, Revision } from "@/lib/memo/types";

// Lecture unique : toutes les fiches et l'avancement de révision (voir lib/memo).
// Les fiches s'ajoutent ici depuis l'app, ou par le chat (skill kilio-memo-ajout).
export async function getMemoSnapshot(): Promise<MemoSnapshot> {
  const supabase = createAdminClient();
  const [fiches, revisions] = await Promise.all([
    fetchAllRows<Tables<"memo_fiches">>((from, to) => supabase.from("memo_fiches").select("*").order("titre").order("id").range(from, to)),
    fetchAllRows<Revision>((from, to) =>
      supabase.from("memo_revisions").select("*").order("fiche_id").order("cle").range(from, to)
    ),
  ]);
  // Colonnes jsonb : leur forme est garantie par `nettoyerFiche` à l'écriture.
  return { fiches: fiches as unknown as Fiche[], revisions, genereLe: new Date().toISOString() };
}

/** `id` absent : création. Renvoie la fiche telle qu'enregistrée. */
export async function enregistrerFiche(saisie: FicheSaisie, id?: string): Promise<ActionResult<Fiche>> {
  if (id !== undefined && !estUuid(id)) return fail("Fiche introuvable.");
  const nettoyage = nettoyerFiche(saisie);
  if (!nettoyage.ok) return fail(nettoyage.erreur);

  const supabase = createAdminClient();
  const table = supabase.from("memo_fiches");
  const { data, error } = id
    ? await table.update({ ...nettoyage.fiche, updated_at: new Date().toISOString() }).eq("id", id).select("*")
    : await table.insert(nettoyage.fiche).select("*");
  if (error) {
    console.error("enregistrerFiche:", error.message);
    return fail("Impossible d'enregistrer la fiche. Réessaie.");
  }
  if (!data?.length) return fail("Cette fiche n'existe plus : rien n'a été enregistré.");

  revalidatePath("/memo");
  return ok(data[0] as unknown as Fiche);
}

export async function supprimerFiche(id: string): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Fiche introuvable.");
  const supabase = createAdminClient();
  const { error } = await supabase.from("memo_fiches").delete().eq("id", id);
  if (error) {
    console.error("supprimerFiche:", error.message);
    return fail("Impossible de supprimer la fiche. Réessaie.");
  }
  revalidatePath("/memo");
  return ok();
}

// Lève en cas d'échec (au lieu de retourner `fail`) : rejouée par la file hors
// ligne (lib/offline/queue.ts), qui s'appuie sur l'exception pour décider d'un
// rejeu. `quandISO` est l'instant réel de la réponse.
export async function noterCarte(ficheId: string, cle: string, note: string, reponse: string, quandISO?: string): Promise<void> {
  if (!estUuid(ficheId) || typeof cle !== "string" || !cle || cle.length > 60) throw new Error("Carte invalide.");
  if (!estNoteRevision(note)) throw new Error("Note de révision invalide.");
  if (typeof reponse !== "string" || reponse.length > 4000) throw new Error("Réponse invalide.");
  const quand = quandISO ? new Date(quandISO) : new Date();
  if (Number.isNaN(quand.getTime())) throw new Error("Date invalide.");

  const supabase = createAdminClient();
  const { data: fiche, error: erreurFiche } = await supabase.from("memo_fiches").select("id").eq("id", ficheId).maybeSingle();
  if (erreurFiche) throw new Error(erreurFiche.message);
  // Fiche supprimée entre-temps : rien à noter.
  if (!fiche) return;
  const { data: avant, error } = await supabase
    .from("memo_revisions")
    .select("reponse, intervalle_jours, facilite, repetitions, dernier_passage")
    .eq("fiche_id", ficheId)
    .eq("cle", cle)
    .maybeSingle();
  if (error) throw new Error(error.message);
  // Idempotence : une réponse déjà appliquée ou plus ancienne n'avance pas la carte.
  if (avant?.dernier_passage && new Date(avant.dernier_passage).getTime() >= quand.getTime()) return;

  const depart = avant && avant.reponse === reponse ? avant : { intervalle_jours: 0, facilite: 2.5, repetitions: 0 };
  const { error: erreurEcriture } = await supabase
    .from("memo_revisions")
    .upsert({ fiche_id: ficheId, cle, reponse, ...prochainEtatCarte(depart, note, quand) }, { onConflict: "fiche_id,cle" });
  if (erreurEcriture) throw new Error(erreurEcriture.message);
}
