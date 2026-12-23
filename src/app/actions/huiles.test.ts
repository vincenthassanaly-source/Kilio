import { expect, it, vi } from "vitest";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) =>
      table === "pharma_he_huiles"
        ? { insert: () => ({ select: () => ({ single: async () => ({ data: { id: "h1" }, error: null }) }) }) }
        : { select: () => ({ eq: async () => ({ data: null, error: { message: "panne" } }) }) },
  }),
}));

import { creerHuile } from "./huiles";

// Une erreur laissait le formulaire de création ouvert : « réessayer » créait la fiche en double.
it("la fiche créée est rendue même si ses cartes de révision ont échoué", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const resultat = await creerHuile({
    nom_fr: "Lavande", nom_latin: "", famille: "", partie_distillee: "", chemotype: "", indications: ["stress"], proprietes: [],
    voies: [], dermocaustique: false, photosensibilisante: false, precautions: [], precautions_details: "", dosage: "",
    mode_emploi: "", notes: "", sources: "",
  });
  expect(resultat).toEqual({ ok: true, data: { id: "h1", cartesEnEchec: true } });
});
