// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { ecritures, fauxSupabase } from "@/test/fake-supabase";

const etat = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));
import { updateReglagesNettoyage } from "./nettoyage";

describe("updateReglagesNettoyage", () => {
  it.each([0, -1, 1.5, NaN, 3651])("refuse le délai %s", async (delai) => {
    const fake = fauxSupabase();
    etat.client = fake.client;
    expect((await updateReglagesNettoyage(true, delai)).ok).toBe(false);
    expect(fake.appels).toHaveLength(0);
  });

  it("accepte dix ans", async () => {
    const fake = fauxSupabase();
    etat.client = fake.client;
    expect((await updateReglagesNettoyage(true, 3650)).ok).toBe(true);
    expect(ecritures(fake.appels, "reglages_nettoyage", "update")[0].payload).toEqual({ actif: true, delai_jours: 3650 });
  });
});
