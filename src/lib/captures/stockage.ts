import type { createAdminClient } from "@/lib/supabase/admin";
import type { TablesUpdate } from "@/lib/supabase/types";
import { versCapture, type Capture } from "./compute";

// Accès à la table `captures` (serveur uniquement).

export type ClientCaptures = ReturnType<typeof createAdminClient>;

const MAX_ESSAIS = 4;

/** Heure de saisie du téléphone (« demain » en dépend), sauf horloge illisible ou en avance. */
export function dateSaisie(creeLe: string): string {
  const saisie = Date.parse(creeLe);
  return new Date(Number.isFinite(saisie) ? Math.min(saisie, Date.now()) : Date.now()).toISOString();
}

async function lireLigne(supabase: ClientCaptures, id: string) {
  const { data, error } = await supabase.from("captures").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/** `null` : capture supprimée entre-temps. Lève si la base ne répond pas. */
export async function lireCapture(supabase: ClientCaptures, id: string): Promise<Capture | null> {
  const ligne = await lireLigne(supabase, id);
  return ligne && versCapture(ligne);
}

/**
 * Relit la capture, calcule les colonnes à écrire et les écrit si personne ne l'a
 * modifiée entre-temps (colonne `revision`), sinon recommence sur la version fraîche.
 * `calculer` renvoie `null` quand il n'y a rien à écrire. Résultat : la capture à
 * jour, ou `null` si elle n'existe plus. Lève si la base ne répond pas.
 */
export async function modifierCapture(
  supabase: ClientCaptures,
  id: string,
  calculer: (capture: Capture) => TablesUpdate<"captures"> | null
): Promise<Capture | null> {
  for (let essai = 0; essai < MAX_ESSAIS; essai++) {
    const ligne = await lireLigne(supabase, id);
    if (!ligne) return null;
    const capture = versCapture(ligne);
    const colonnes = calculer(capture);
    if (!colonnes) return capture;
    const { data, error } = await supabase
      .from("captures")
      .update({ ...colonnes, revision: ligne.revision + 1 })
      .eq("id", id)
      .eq("revision", ligne.revision)
      .select("*")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (data) return versCapture(data);
  }
  throw new Error("capture modifiée en même temps ailleurs");
}
