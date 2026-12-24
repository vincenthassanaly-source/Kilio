"use server";

import { plageDatesValide } from "@/lib/validation";
import { revalidatePath, updateTag } from "next/cache";
import {
  calculerStreak,
  calculerStreakHebdo,
  erreurValeurEntree,
  estFait,
  iconeValide,
  LONGUEUR_MAX_NOM_HABITUDE,
  LONGUEUR_MAX_UNITE_HABITUDE,
  lundiDe,
  VALEUR_MAX_ENTREE_HABITUDE,
} from "@/lib/habitudes/compute";
import { aujourdhuiParis } from "@/lib/date/paris";
import { shiftDate } from "@/lib/date/iso";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchAllRows } from "@/lib/supabase/pagination";
import { HABITUDES_TAG } from "@/lib/habitudes/tags";
import type { Enums, Tables } from "@/lib/supabase/types";
import { estUuid } from "@/lib/uuid";
import { fail, ok, type ActionResult } from "@/lib/actions/result";

// `habitude` : champs enregistrés par une modification, pour que la carte les
// affiche sans attendre la relecture.
export type HabitudeFormState = { error: string | null; habitude?: HabitudeInput };

const TYPES: readonly Enums<"habitude_type">[] = ["boolean", "streak", "quantifiee"];

type HabitudeInput = {
  nom: string;
  type: Enums<"habitude_type">;
  unite: string | null;
  valeur_cible: number | null;
  icone: string | null;
  frequence_hebdo: number | null;
};

type ParseResult =
  | { ok: true; value: HabitudeInput }
  | { ok: false; error: string };

function parseHabitudeInput(formData: FormData): ParseResult {
  const nom = String(formData.get("nom") ?? "").trim();
  const type = String(formData.get("type") ?? "");
  const unite = String(formData.get("unite") ?? "").trim();
  const valeurCibleRaw = String(formData.get("valeur_cible") ?? "").trim();
  const icone = String(formData.get("icone") ?? "").trim();
  const frequenceRaw = String(formData.get("frequence_hebdo") ?? "").trim();

  if (!nom) return { ok: false, error: "Le nom est requis." };
  if (nom.length > LONGUEUR_MAX_NOM_HABITUDE) {
    return { ok: false, error: `Le nom ne doit pas dépasser ${LONGUEUR_MAX_NOM_HABITUDE} caractères.` };
  }
  if (!TYPES.includes(type as Enums<"habitude_type">)) {
    return { ok: false, error: "Type d'habitude invalide." };
  }
  if (unite.length > LONGUEUR_MAX_UNITE_HABITUDE) {
    return { ok: false, error: `L'unité ne doit pas dépasser ${LONGUEUR_MAX_UNITE_HABITUDE} caractères.` };
  }
  if (!iconeValide(icone)) return { ok: false, error: "L'icône doit être un seul emoji." };

  const estQuantifiee = type === "quantifiee";

  let valeur_cible: number | null = null;
  if (estQuantifiee && valeurCibleRaw) {
    valeur_cible = Number(valeurCibleRaw);
    if (!Number.isFinite(valeur_cible) || valeur_cible <= 0) {
      return { ok: false, error: "L'objectif doit être un nombre positif." };
    }
    // La base garde deux décimales : 0,001 y deviendrait 0, toujours atteint.
    if (valeur_cible < 0.01) return { ok: false, error: "L'objectif doit être d'au moins 0,01." };
    if (valeur_cible > VALEUR_MAX_ENTREE_HABITUDE) {
      return {
        ok: false,
        error: `L'objectif ne peut pas dépasser ${VALEUR_MAX_ENTREE_HABITUDE.toLocaleString("fr-FR")}.`,
      };
    }
  }

  // Vide = quotidienne ; sinon "X fois par semaine" (1 à 6).
  let frequence_hebdo: number | null = null;
  if (frequenceRaw) {
    frequence_hebdo = Number(frequenceRaw);
    if (!Number.isInteger(frequence_hebdo) || frequence_hebdo < 1 || frequence_hebdo > 6) {
      return { ok: false, error: "La fréquence doit être un nombre de 1 à 6 fois par semaine." };
    }
  }

  return {
    ok: true,
    value: {
      nom,
      type: type as Enums<"habitude_type">,
      frequence_hebdo,
      unite: estQuantifiee && unite ? unite : null,
      valeur_cible,
      icone: icone || null,
    },
  };
}

export async function creerHabitude(
  _prevState: HabitudeFormState,
  formData: FormData
): Promise<HabitudeFormState> {
  const parsed = parseHabitudeInput(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = createAdminClient();

  const { data: dernier, error: erreurOrdre } = await supabase
    .from("habitudes")
    .select("ordre")
    .order("ordre", { ascending: false })
    .limit(1)
    .maybeSingle();
  // Sans l'ordre, l'habitude partirait en tête de liste : mieux vaut réessayer.
  if (erreurOrdre) {
    console.error("creerHabitude:", erreurOrdre.message);
    return { error: "Impossible d'ajouter l'habitude. Réessaie." };
  }

  const { error } = await supabase.from("habitudes").insert({
    ...parsed.value,
    ordre: (dernier?.ordre ?? -1) + 1,
  });

  // Le message de la base (en anglais, technique) va au journal, pas à l'écran.
  if (error) {
    console.error("creerHabitude:", error.message);
    return { error: "Impossible d'ajouter l'habitude. Réessaie." };
  }

  revalidatePath("/habitudes");
  updateTag(HABITUDES_TAG);
  return { error: null };
}

export async function modifierHabitude(
  _prevState: HabitudeFormState,
  formData: FormData
): Promise<HabitudeFormState> {
  const id = String(formData.get("id") ?? "");
  if (!estUuid(id)) return { error: "Habitude introuvable." };

  const parsed = parseHabitudeInput(formData);
  if (!parsed.ok) return { error: parsed.error };

  const supabase = createAdminClient();
  const { error } = await supabase.from("habitudes").update(parsed.value).eq("id", id);

  if (error) {
    console.error("modifierHabitude:", error.message);
    return { error: "Impossible d'enregistrer l'habitude. Réessaie." };
  }

  revalidatePath("/habitudes");
  updateTag(HABITUDES_TAG);
  return { error: null, habitude: parsed.value };
}

// Archivage plutôt que suppression : `actif = false` retire l'habitude de la
// vue "Aujourd'hui" tout en conservant habitude_entries (ON DELETE CASCADE
// sinon détruirait l'historique/heatmap). `archivee_le` date l'archivage.
// `archiveeLe` : jour (AAAA-MM-JJ) où l'utilisateur a supprimé l'habitude. Une
// suppression rejouée depuis la file hors ligne arrive parfois des jours plus
// tard : sans cette date, l'archivage serait daté du jour du rejeu.
export async function supprimerHabitude(id: string, archiveeLe?: string) {
  if (!estUuid(id)) throw new Error("Habitude introuvable.");
  const supabase = createAdminClient();
  const jour =
    typeof archiveeLe === "string" && /^\d{4}-\d{2}-\d{2}$/.test(archiveeLe) && archiveeLe <= aujourdhuiParis()
      ? archiveeLe
      : aujourdhuiParis();
  const { error } = await supabase
    .from("habitudes")
    .update({ actif: false, archivee_le: jour })
    .eq("id", id);

  if (error) throw new Error(error.message);

  revalidatePath("/habitudes");
  updateTag(HABITUDES_TAG);
}

// Inverse de l'archivage : l'habitude revient dans Aujourd'hui avec tout son
// historique (rien n'avait été effacé).
export async function desarchiverHabitude(id: string): Promise<ActionResult> {
  if (!estUuid(id)) return fail("Habitude introuvable.");
  const supabase = createAdminClient();
  const { error } = await supabase.from("habitudes").update({ actif: true, archivee_le: null }).eq("id", id);
  if (error) return fail("Impossible de désarchiver l'habitude. Réessaie.");

  revalidatePath("/habitudes");
  updateTag(HABITUDES_TAG);
  return ok();
}

export async function enregistrerEntreeHabitude(
  habitudeId: string,
  date: string,
  valeur: number
) {
  if (!estUuid(habitudeId)) throw new Error("Habitude introuvable.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("Date invalide.");
  const erreur = erreurValeurEntree(valeur);
  if (erreur) throw new Error(erreur);

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("habitude_entries")
    .upsert({ habitude_id: habitudeId, date, valeur }, { onConflict: "habitude_id,date" });

  if (error) throw new Error(error.message);

  revalidatePath("/habitudes");
  // Le dashboard en dépend.
  revalidatePath("/");
  updateTag(HABITUDES_TAG);
}

// Colonnes lues par les écrans et le calcul des séries (jusqu'à un an de lignes par habitude).
type EntreeLue = Pick<Tables<"habitude_entries">, "habitude_id" | "date" | "valeur">;

export type HabitudeDuJour = Tables<"habitudes"> & {
  entreeDuJour: EntreeLue | null;
  // Jours (quotidienne/série) ou semaines (fréquence hebdo) consécutifs.
  streak: number;
  // Fréquence hebdo uniquement : check faits cette semaine (lundi-dimanche).
  faitsCetteSemaine: number;
};

// Période d'historique lue d'un coup pour calculer les séries.
const JOURS_PAR_LECTURE = 365;

export async function getHabitudesDuJour(date: string): Promise<HabitudeDuJour[]> {
  const supabase = createAdminClient();

  const { data: habitudes, error: habitudesError } = await supabase
    .from("habitudes")
    .select("*")
    .eq("actif", true)
    .order("ordre", { ascending: true });

  if (habitudesError) throw new Error(habitudesError.message);
  if (!habitudes || habitudes.length === 0) return [];

  const entriesParHabitude = new Map<string, Map<string, number>>();
  const entreeDuJourParHabitude = new Map<string, EntreeLue>();
  // Lecture paginée : une année de quelques habitudes dépasse les 1000 lignes
  // que PostgREST renvoie au plus, et la troncature est silencieuse (la coche
  // du jour disparaissait, les séries retombaient à zéro).
  async function lireEntrees(ids: string[], debut: string, fin: string) {
    if (ids.length === 0) return;
    const entries = await fetchAllRows((from, to) =>
      supabase
        .from("habitude_entries")
        .select("habitude_id, date, valeur")
        .in("habitude_id", ids)
        .gte("date", debut)
        .lte("date", fin)
        .order("date", { ascending: false })
        .order("habitude_id", { ascending: true })
        .range(from, to)
    );
    for (const entry of entries) {
      if (!entriesParHabitude.has(entry.habitude_id)) entriesParHabitude.set(entry.habitude_id, new Map());
      entriesParHabitude.get(entry.habitude_id)!.set(entry.date, entry.valeur);
      if (entry.date === date) entreeDuJourParHabitude.set(entry.habitude_id, entry);
    }
  }

  const calculerSerie = (habitude: (typeof habitudes)[number]) => {
    const entries = entriesParHabitude.get(habitude.id) ?? new Map<string, number>();
    if (habitude.frequence_hebdo != null) return calculerStreakHebdo(habitude, entries, date);
    return habitude.type === "streak" ? calculerStreak(entries, date) : 0;
  };

  // Un an d'historique pour les habitudes à série, le seul jour demandé pour
  // les autres.
  const avecSerie = habitudes.filter((h) => h.type === "streak" || h.frequence_hebdo != null);
  const idsSansSerie = habitudes.filter((h) => !avecSerie.includes(h)).map((h) => h.id);
  let debut = shiftDate(date, -JOURS_PAR_LECTURE);
  await Promise.all([
    lireEntrees(avecSerie.map((h) => h.id), debut, date),
    lireEntrees(idsSansSerie, date, date),
  ]);

  // Une série qui remonte jusqu'au bord de la période lue continue peut-être
  // avant : on lit l'année précédente, sinon elle resterait bloquée à un an.
  for (let joursLus = JOURS_PAR_LECTURE; ; joursLus += JOURS_PAR_LECTURE) {
    const aProlonger = avecSerie.filter((h) => calculerSerie(h) * (h.frequence_hebdo != null ? 7 : 1) >= joursLus - 7);
    if (aProlonger.length === 0) break;
    const fin = shiftDate(debut, -1);
    debut = shiftDate(debut, -JOURS_PAR_LECTURE);
    await lireEntrees(aProlonger.map((h) => h.id), debut, fin);
  }

  const lundi = lundiDe(date);

  return habitudes.map((habitude) => {
    const entriesDeLHabitude = entriesParHabitude.get(habitude.id) ?? new Map<string, number>();
    const hebdo = habitude.frequence_hebdo != null;

    let faitsCetteSemaine = 0;
    if (hebdo) {
      for (const [jour, valeur] of entriesDeLHabitude) {
        if (jour >= lundi && jour <= date && estFait(habitude, valeur)) faitsCetteSemaine += 1;
      }
    }

    return {
      ...habitude,
      entreeDuJour: entreeDuJourParHabitude.get(habitude.id) ?? null,
      streak: calculerSerie(habitude),
      faitsCetteSemaine,
    };
  });
}

// Habitudes archivées (`actif = false`), la plus récemment archivée d'abord :
// lecture seule, pour l'écran « Archives » (leur historique reste en base).
export async function getHabitudesArchivees(): Promise<Tables<"habitudes">[]> {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("habitudes")
    .select("*")
    .eq("actif", false)
    .order("archivee_le", { ascending: false, nullsFirst: false })
    .order("ordre", { ascending: true });

  if (error) throw new Error(error.message);

  return data ?? [];
}

// `debutMois`/`finMois` au format ISO (yyyy-MM-dd), bornes incluses.
export async function getHistoriqueHabitude(
  habitudeId: string,
  debutMois: string,
  finMois: string
): Promise<Tables<"habitude_entries">[]> {
  if (!estUuid(habitudeId)) throw new Error("Habitude introuvable.");
  if (!plageDatesValide(debutMois, finMois)) throw new Error("Date invalide.");
  const supabase = createAdminClient();

  const { data, error } = await supabase
    .from("habitude_entries")
    .select("*")
    .eq("habitude_id", habitudeId)
    .gte("date", debutMois)
    .lte("date", finMois)
    .order("date", { ascending: true });

  if (error) throw new Error(error.message);

  return data ?? [];
}
