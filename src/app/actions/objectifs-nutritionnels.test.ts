// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import { ecritures, fauxSupabase } from "@/test/fake-supabase";

const etat = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));

import { upsertObjectif } from "./objectifs-nutritionnels";

let fake: ReturnType<typeof fauxSupabase>;
beforeEach(() => {
  fake = fauxSupabase();
  etat.client = fake.client;
});

function envoyer(champs: Record<string, string>) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) f.set(cle, valeur);
  return upsertObjectif({ error: null }, f);
}

it("vider l'objectif d'entraînement le supprime vraiment", async () => {
  expect(await envoyer({ repos_kcal_cible: "2000", entrainement_kcal_cible: "" })).toEqual({ error: null });
  expect(ecritures(fake.appels, "objectifs_nutritionnels", "delete")).toHaveLength(1);
});

it("refuse des macros sans kcal au lieu de les perdre en silence", async () => {
  const { error } = await envoyer({ repos_kcal_cible: "2000", entrainement_proteines_cible_g: "150" });
  expect(error).toMatch(/Renseigne aussi les kcal/);
  expect(ecritures(fake.appels, "objectifs_nutritionnels", "upsert")).toHaveLength(0);
});

it("refuse un objectif de 0 kcal", async () => {
  expect((await envoyer({ repos_kcal_cible: "0" })).error).toMatch(/supérieur à 0/);
});
