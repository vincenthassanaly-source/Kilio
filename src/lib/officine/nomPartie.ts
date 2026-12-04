// Module serveur uniquement (clé de service) : importé seulement par la page serveur de la partie.
import { createAdminClient } from "@/lib/supabase/admin";
import { estUuid } from "@/lib/uuid";

/** Nom d'une partie pour le titre du document (métadonnées serveur) ; null si absente, invalide ou illisible. */
export async function nomDePartie(partieId: string): Promise<string | null> {
  if (!estUuid(partieId)) return null;
  try {
    const { data } = await createAdminClient().from("officine_parties").select("nom").eq("id", partieId).maybeSingle();
    return data?.nom ?? null;
  } catch {
    return null;
  }
}
