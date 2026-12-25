import type { CibleDecision } from "@/lib/officine/pedagogie/priorite";

// L'écran d'une partie garde dans l'adresse ce qui est ouvert (onglet, vue des Livres, exercice) : un rechargement y ramène.

export type Onglet = "semaine" | "decider" | "livres";
export type VueCompta = "resultat" | "bilan" | "balance" | "journal";
export type VueLivres = VueCompta | "glossaire";

type Adresse = {
  onglet: Onglet;
  vue: VueLivres;
  /** Exercice demandé (`?exercice=2027`). */
  annee?: number;
  /** Endroit de « Décider » visé par une ancienne adresse. */
  vers?: CibleDecision;
};

const ONGLETS: readonly Onglet[] = ["semaine", "decider", "livres"];
const VUES: readonly VueLivres[] = ["resultat", "bilan", "balance", "journal", "glossaire"];

/** Adresses d'avant la refonte en trois onglets : chacune mène à l'endroit qui a repris son contenu. */
const ANCIENS_ONGLETS: Record<string, { onglet: Onglet; vue?: VueLivres; vers?: CibleDecision }> = {
  tableau: { onglet: "semaine" },
  reglages: { onglet: "decider" },
  fournisseurs: { onglet: "decider", vers: "labos" },
  compta: { onglet: "livres" },
  comprendre: { onglet: "livres", vue: "glossaire" },
};

export function lireAdresse(): Adresse {
  if (typeof window === "undefined") return { onglet: "semaine", vue: "resultat" };
  const params = new URLSearchParams(window.location.search);
  const demande = params.get("onglet") ?? "";
  const ancien = Object.hasOwn(ANCIENS_ONGLETS, demande) ? ANCIENS_ONGLETS[demande] : undefined;
  const annee = Number(params.get("exercice"));
  return {
    onglet: ONGLETS.find((o) => o === demande) ?? ancien?.onglet ?? "semaine",
    vue: ancien?.vue ?? VUES.find((v) => v === params.get("vue")) ?? "resultat",
    annee: Number.isInteger(annee) && annee > 0 ? annee : undefined,
    vers: ancien?.vers,
  };
}

/** Adresse de la page une fois sur cet onglet. La vue et l'exercice sont propres aux Livres : ils ne suivent pas ailleurs. */
export function adresseDe(onglet: Onglet, vue?: VueLivres): URL {
  const url = new URL(window.location.href);
  if (onglet === "semaine") url.searchParams.delete("onglet");
  else url.searchParams.set("onglet", onglet);
  if (onglet !== "livres") {
    url.searchParams.delete("vue");
    url.searchParams.delete("exercice");
  } else if (vue && vue !== "resultat") url.searchParams.set("vue", vue);
  return url;
}

/**
 * Écrit un paramètre des Livres sans changer d'écran. État `null` et non `history.state` : Next ignore un état qui porte ses
 * marqueurs internes, et remettrait l'ancienne adresse à la revalidation suivante (après avoir joué ou renommé).
 */
export function ecrireAdresse(cle: "vue" | "exercice", valeur: string | undefined) {
  const url = new URL(window.location.href);
  if (valeur === undefined) url.searchParams.delete(cle);
  else url.searchParams.set(cle, valeur);
  window.history.replaceState(null, "", url);
}
