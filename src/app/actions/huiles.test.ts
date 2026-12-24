import { expect, it, vi } from "vitest";

const modifiees = vi.hoisted(() => ({ lignes: [] as { id: string }[], updates: 0 }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) =>
      table === "pharma_he_huiles"
        ? {
            insert: () => ({ select: () => ({ single: async () => ({ data: { id: "h1" }, error: null }) }) }),
            update: () => {
              modifiees.updates++;
              return { eq: () => ({ select: async () => ({ data: modifiees.lignes, error: null }) }) };
            },
          }
        : { select: () => ({ eq: async () => ({ data: null, error: { message: "panne" } }) }) },
  }),
}));

import { creerHuile, modifierHuile, supprimerHuile } from "./huiles";

const LAVANDE = {
  nom_fr: "Lavande", nom_latin: "", famille: "", partie_distillee: "", chemotype: "", indications: ["stress"], proprietes: [],
  voies: [], dermocaustique: false, photosensibilisante: false, precautions: [], precautions_details: "", dosage: "",
  mode_emploi: "", notes: "", sources: "",
};

// Une erreur laissait le formulaire de création ouvert : « réessayer » créait la fiche en double.
it("la fiche créée est rendue même si ses cartes de révision ont échoué", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const resultat = await creerHuile(LAVANDE);
  expect(resultat).toEqual({ ok: true, data: { id: "h1", cartesEnEchec: true } });
});

it("une huile supprimée entre-temps n'est pas annoncée comme enregistrée", async () => {
  modifiees.lignes = [];
  expect(await modifierHuile("11111111-1111-4111-8111-111111111111", LAVANDE)).toEqual({
    ok: false,
    error: "Cette huile n'existe plus : rien n'a été enregistré.",
  });
});

it("refuse un identifiant invalide sans toucher la base", async () => {
  modifiees.updates = 0;
  expect(await modifierHuile("nouvelle", LAVANDE)).toEqual({ ok: false, error: "Huile introuvable." });
  expect(await supprimerHuile("nouvelle")).toEqual({ ok: false, error: "Huile introuvable." });
  expect(modifiees.updates).toBe(0);
});
