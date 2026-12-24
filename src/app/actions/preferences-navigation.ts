"use server";

import { NAV_ITEMS } from "@/lib/navigation/registry";
import { revalidatePath, updateTag } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { memeOrdre, type ResultatOrdre } from "@/lib/navigation/ordre";
import {
  PREFERENCES_ID,
  PREFERENCES_NAVIGATION_TAG,
  resolveModulesBarreBasse,
  resolveOrdreGrillePlus,
} from "@/lib/navigation/preferences";

// La lecture (mise en cache) est dans src/lib/navigation/preferences.ts.
// Chaque écriture expire ce cache via updateTag : la requête suivante relit
// la base (lecture de ses propres écritures), et la coquille statique des
// routes (app) est régénérée avec le nouvel ordre.
//
// `base` est l'ordre que l'écran croyait enregistré. Chaque écriture remplace
// la liste entière : sans cette comparaison, un écran périmé (autre appareil,
// page en cache, ordre par défaut servi pendant une panne de la base) effaçait
// l'ordre personnalisé au premier déplacement. Facultatif : une page ouverte
// avant ce changement ne l'envoie pas.

const HREFS_CONNUS: ReadonlySet<string> = new Set(NAV_ITEMS.map((item) => item.href));

/** Seuls les modules du registre sont enregistrés (une seule fois chacun). */
function verifierModules(hrefs: string[]) {
  if (!Array.isArray(hrefs) || hrefs.some((h) => !HREFS_CONNUS.has(h)) || new Set(hrefs).size !== hrefs.length) {
    throw new Error("Module inconnu.");
  }
}

async function enregistrer(
  colonne: "ordre_grille_plus" | "modules_barre_basse",
  resoudre: (enregistre: string[]) => string[],
  hrefs: string[],
  base: string[] | undefined
): Promise<ResultatOrdre> {
  verifierModules(hrefs);
  const supabase = createAdminClient();
  // `single()` : une ligne absente est une erreur, pas une écriture sans effet.
  const { data, error: erreurLecture } = await supabase
    .from("preferences_navigation")
    .select("*")
    .eq("id", PREFERENCES_ID)
    .single();
  if (erreurLecture) throw new Error(erreurLecture.message);

  const actuel = resoudre(data[colonne]);
  const voulu = resoudre(hrefs);
  // `actuel` égal à `voulu` : déjà enregistré par un envoi dont la réponse s'est perdue.
  if (base && !memeOrdre(actuel, base) && !memeOrdre(actuel, voulu)) return { statut: "perime", actuel };

  const { error } = await supabase
    .from("preferences_navigation")
    .update(colonne === "ordre_grille_plus" ? { ordre_grille_plus: voulu } : { modules_barre_basse: voulu })
    .eq("id", PREFERENCES_ID);
  if (error) throw new Error(error.message);
  return { statut: "enregistre" };
}

export async function updateOrdreGrillePlus(hrefs: string[], base?: string[]): Promise<ResultatOrdre> {
  const resultat = await enregistrer("ordre_grille_plus", resolveOrdreGrillePlus, hrefs, base);
  // Aussi quand l'écran était périmé : le cache qui l'a servi peut l'être.
  updateTag(PREFERENCES_NAVIGATION_TAG);
  revalidatePath("/plus");
  return resultat;
}

export async function updateModulesBarreBasse(hrefs: string[], base?: string[]): Promise<ResultatOrdre> {
  if (hrefs.length !== 4) throw new Error("La barre du bas doit contenir exactement 4 emplacements.");
  verifierModules(hrefs);

  const resultat = await enregistrer("modules_barre_basse", resolveModulesBarreBasse, hrefs, base);
  updateTag(PREFERENCES_NAVIGATION_TAG);
  // BottomNav est monté dans src/app/(app)/layout.tsx, partagé par toutes
  // les pages de l'app : type "layout" (voir node_modules/next/dist/docs/
  // .../revalidatePath.md, section "Revalidating all data") pour invalider
  // ce layout et toutes les pages en dessous, pas seulement "/".
  revalidatePath("/", "layout");
  return resultat;
}
