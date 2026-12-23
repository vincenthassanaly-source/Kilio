"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { CatalogueJournal } from "@/app/actions/journal";
import type { Nutrition } from "@/lib/nutrition/compute";
import { queryKeys } from "@/lib/query/keys";

/**
 * Le panneau « Ajouter un repas » garde son catalogue 5 minutes en cache : une
 * recette tout juste créée n'y était pas, une recette corrigée y gardait ses
 * anciennes kcal. La fiche compare donc sa version à celle du cache et le
 * périme si elles diffèrent. Ne rend rien.
 */
export function SynchroCatalogue({ id, nom, parPortion }: { id: string; nom: string; parPortion: Nutrition }) {
  const queryClient = useQueryClient();
  const { kcal, proteines, glucides, lipides } = parPortion;

  useEffect(() => {
    const catalogue = queryClient.getQueryData<CatalogueJournal>(queryKeys.catalogueJournal);
    if (!catalogue) return;
    const connue = catalogue.items.find((i) => i.type === "recette" && i.id === id);
    const pareil = (a: number, b: number) => Math.abs(a - b) < 0.05;
    const aJour =
      connue?.type === "recette" &&
      connue.nom === nom &&
      pareil(connue.parPortion.kcal, kcal) &&
      pareil(connue.parPortion.proteines, proteines) &&
      pareil(connue.parPortion.glucides, glucides) &&
      pareil(connue.parPortion.lipides, lipides);
    if (aJour) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.catalogueJournal });
    void queryClient.invalidateQueries({ queryKey: ["resume-nutrition"] });
  }, [queryClient, id, nom, kcal, proteines, glucides, lipides]);

  return null;
}
