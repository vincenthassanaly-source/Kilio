import { appelerGemini } from "@/lib/gemini/appel";
import { aujourdhuiParis, heureParis } from "@/lib/date/paris";
import type { createAdminClient } from "@/lib/supabase/admin";
import { construirePrompt, normaliserReponse, SCHEMA_SAISIE, type ElementSaisie } from "@/lib/saisie/compute";

// Saisie en langage naturel : une phrase devient des éléments PROPOSÉS (tâche,
// événement, note, courses). Rien n'est écrit ici (serveur uniquement).

const TIMEOUT_MS = 20_000;
const MAX_ESSAIS = 2;

// Plafond de débit par instance (best effort), pour protéger le quota gratuit
// partagé avec le Réveil, le tri de documents et le carnet.
const FENETRE_MS = 60_000;
const MAX_APPELS_PAR_FENETRE = 8;
let appelsRecents: number[] = [];

/** Vrai si le plafond de débit est atteint ; sinon compte l'appel qui va suivre. */
export function limiteSaisieAtteinte(maintenant: number = Date.now()): boolean {
  appelsRecents = appelsRecents.filter((t) => maintenant - t < FENETRE_MS);
  if (appelsRecents.length >= MAX_APPELS_PAR_FENETRE) return true;
  appelsRecents.push(maintenant);
  return false;
}

export type Interpretation = { ok: true; elements: ElementSaisie[] } | { ok: false; code: "quota" | "echec" };

/**
 * `moment` : quand la phrase a été tapée. « Demain » écrit hors ligne lundi reste
 * mardi, même analysé mercredi.
 */
export async function interpreterPhrase(
  supabase: ReturnType<typeof createAdminClient>,
  phrase: string,
  moment: Date
): Promise<Interpretation> {
  const [listesRes, tagsRes] = await Promise.all([
    supabase.from("listes_taches").select("id, nom").order("ordre", { ascending: true }),
    supabase.from("tags").select("id, nom").order("nom", { ascending: true }),
  ]);
  const contexte = {
    aujourdhui: aujourdhuiParis(moment),
    heure: heureParis(moment),
    // Listes et tags ne sont qu'un confort : une erreur de lecture n'empêche pas la
    // suggestion (la liste par défaut est choisie au classement).
    listes: listesRes.error ? [] : (listesRes.data ?? []),
    tags: tagsRes.error ? [] : (tagsRes.data ?? []),
  };
  const prompt = construirePrompt(phrase, contexte);

  for (let essai = 1; essai <= MAX_ESSAIS; essai++) {
    // Le détail d'un échec est journalisé par `appelerGemini`.
    const resultat = await appelerGemini({
      prompt,
      schema: SCHEMA_SAISIE,
      timeoutMs: TIMEOUT_MS,
      temperature: 0,
      etiquette: "saisie-naturelle",
    });
    if (!resultat.ok) {
      if (resultat.code === "quota") return { ok: false, code: "quota" };
      continue;
    }
    const elements = normaliserReponse(resultat.brut, contexte);
    if (elements !== null) return { ok: true, elements };
    console.error("[saisie-naturelle] réponse inattendue");
  }
  return { ok: false, code: "echec" };
}
