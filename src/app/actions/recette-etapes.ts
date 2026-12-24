"use server";

import { TEXTE_LONG_MAX, erreurLongueur, premiereErreur } from "@/lib/validation";
import { revalidatePath } from "next/cache";
import { fail, ok, type ActionResult } from "@/lib/actions/result";
import { createAdminClient } from "@/lib/supabase/admin";
import { estUuid } from "@/lib/uuid";

export type EtapeFormState = { error: string | null };

function revalidateRecette(recette_id: string) {
  revalidatePath("/nutrition/recettes");
  revalidatePath(`/nutrition/recettes/${recette_id}`);
}

function erreurTextes(titre: string, consigne: string, astuce: string): string | null {
  return premiereErreur(
    erreurLongueur(titre, "Le titre"),
    erreurLongueur(consigne, "La consigne", TEXTE_LONG_MAX),
    erreurLongueur(astuce, "L'astuce", TEXTE_LONG_MAX)
  );
}

export async function addEtape(
  _prevState: EtapeFormState,
  formData: FormData
): Promise<EtapeFormState> {
  const recette_id = String(formData.get("recette_id") ?? "");
  const titre = String(formData.get("titre") ?? "").trim();
  const consigne = String(formData.get("consigne") ?? "").trim();
  const astuce = String(formData.get("astuce") ?? "").trim();

  if (!estUuid(recette_id)) return { error: "Recette introuvable." };
  if (!consigne) {
    return { error: "La consigne est requise." };
  }
  const tropLong = erreurTextes(titre, consigne, astuce);
  if (tropLong) return { error: tropLong };

  const supabase = createAdminClient();
  // `ordre` calculé côté serveur, pas confié au client (voir
  // recette-ingredients-libres.ts, même fix, CLICK-PATH-205).
  const { data: derniere } = await supabase
    .from("recette_etapes")
    .select("ordre")
    .eq("recette_id", recette_id)
    .order("ordre", { ascending: false })
    .limit(1)
    .maybeSingle();
  const ordre = (derniere?.ordre ?? -1) + 1;

  const { error } = await supabase.from("recette_etapes").insert({
    recette_id,
    titre: titre || null,
    consigne,
    astuce: astuce || null,
    ordre,
  });

  if (error) return { error: "L'étape n'a pas pu être ajoutée. Réessaie." };

  revalidateRecette(recette_id);
  return { error: null };
}

// Contrat T1 (lib/actions/result.ts) : l'échec est retourné, jamais levé.
export async function updateEtape(
  id: string,
  recette_id: string,
  titre: string,
  consigne: string,
  astuce: string
): Promise<ActionResult> {
  if (!estUuid(id) || !estUuid(recette_id)) return fail("Étape introuvable.");
  const trimmedConsigne = consigne.trim();
  if (!trimmedConsigne) {
    return fail("La consigne est requise.");
  }
  const tropLong = erreurTextes(titre.trim(), trimmedConsigne, astuce.trim());
  if (tropLong) return fail(tropLong);

  const supabase = createAdminClient();
  const { error, count } = await supabase
    .from("recette_etapes")
    .update(
      {
        titre: titre.trim() || null,
        consigne: trimmedConsigne,
        astuce: astuce.trim() || null,
      },
      { count: "exact" }
    )
    .eq("id", id);

  if (error) {
    console.error("updateEtape : échec de la mise à jour", error);
    return fail("La modification a échoué. Réessaie.");
  }
  if (!count) {
    return fail("Modification impossible : cette étape est introuvable.");
  }

  revalidateRecette(recette_id);
  return ok();
}

export async function removeEtape(id: string, recette_id: string): Promise<ActionResult> {
  if (!estUuid(id) || !estUuid(recette_id)) return fail("Étape introuvable.");
  const supabase = createAdminClient();
  const { error, count } = await supabase
    .from("recette_etapes")
    .delete({ count: "exact" })
    .eq("id", id);

  if (error) {
    console.error("removeEtape : échec de la suppression", error);
    return fail("La suppression a échoué. Réessaie.");
  }
  if (!count) {
    return fail("Suppression impossible : cette étape est introuvable.");
  }

  revalidateRecette(recette_id);
  return ok();
}
