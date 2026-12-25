import { interpreterPhrase, limiteSaisieAtteinte } from "@/lib/saisie/interpreter";
import { colonnesPropositions, creerPropositions, type Capture } from "./compute";
import { lireCapture, modifierCapture, type ClientCaptures } from "./stockage";

// Au-delà, l'appel précédent est considéré comme perdu (fonction coupée).
const RESERVATION_MS = 60_000;

export type ResultatAnalyse =
  /** Analysée, ou Gemini indisponible (état enregistré avec la capture). */
  | { code: "ok"; capture: Capture }
  /** Plafond de débit atteint, ou autre appel en cours : réessayer plus tard. */
  | { code: "debit" | "en_cours" }
  | { code: "absente" };

/**
 * Demande une suggestion à Gemini et l'enregistre avec la capture : une seule fois
 * par capture, même avec deux onglets. `relancer` : nouvel essai demandé à la main
 * après un échec. Rien n'est écrit dans les modules. Lève si la base ne répond pas.
 */
export async function analyserCapture(supabase: ClientCaptures, id: string, relancer: boolean): Promise<ResultatAnalyse> {
  const capture = await lireCapture(supabase, id);
  if (!capture) return { code: "absente" };
  const aFaire = capture.etat === "a_analyser" || (relancer && capture.etat !== "analysee");
  if (!aFaire) return { code: "ok", capture };

  if (limiteSaisieAtteinte()) return { code: "debit" };

  const { data: reservee, error } = await supabase
    .from("captures")
    .update({ etat_analyse: "a_analyser", analyse_demandee_le: new Date().toISOString() })
    .eq("id", id)
    .neq("etat_analyse", "analysee")
    .or(`analyse_demandee_le.is.null,analyse_demandee_le.lt.${new Date(Date.now() - RESERVATION_MS).toISOString()}`)
    .select("id")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!reservee) return { code: "en_cours" };

  const interpretation = await interpreterPhrase(supabase, capture.texte, new Date(capture.creeLe));
  const aJour = await modifierCapture(supabase, id, (c) => {
    // Classée à la main pendant l'appel : la suggestion n'a plus d'objet.
    if (c.etat === "analysee") return null;
    return interpretation.ok
      ? colonnesPropositions(
          creerPropositions(c.texte, interpretation.elements, () => crypto.randomUUID()),
          new Date().toISOString()
        )
      : { etat_analyse: interpretation.code, analyse_demandee_le: null };
  });
  return aJour ? { code: "ok", capture: aJour } : { code: "absente" };
}
