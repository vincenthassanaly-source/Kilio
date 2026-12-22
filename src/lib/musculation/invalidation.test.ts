import { QueryClient } from "@tanstack/react-query";
import { expect, it } from "vitest";
import { queryKeys } from "@/lib/query/keys";
import { invaliderSeances } from "./invalidation";

it("une séance enregistrée, corrigée ou supprimée rafraîchit aussi les statistiques, la semaine et la cible kcal", () => {
  const client = new QueryClient();
  const cles = [
    queryKeys.musculationHistorique(30),
    queryKeys.musculationResume("semaine", 0),
    queryKeys.musculationStatsExercice("x"),
    queryKeys.musculationExercicesPratiques,
    queryKeys.seances,
    ["resume-nutrition", "2026-12-22"],
  ];
  for (const cle of cles) client.setQueryData(cle, {});

  invaliderSeances(client);

  for (const cle of cles) expect(client.getQueryState(cle)?.isInvalidated, String(cle)).toBe(true);
});
