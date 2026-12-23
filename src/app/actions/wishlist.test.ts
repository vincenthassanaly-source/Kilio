// @vitest-environment node
import { expect, it, vi } from "vitest";
import { ecritures, fauxSupabase } from "@/test/fake-supabase";

const etat = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));
import { creerEnvie } from "./wishlist";

const ID = "11111111-1111-4111-8111-111111111111";

it("renvoyer la même saisie après une coupure ne crée pas de doublon", async () => {
  const fiche = { id: ID, nom: "Lampe", image_url: null };
  const fake = fauxSupabase((a) =>
    a.action === "insert" ? { error: { message: "duplicate key", code: "23505" } } : { data: fiche }
  );
  etat.client = fake.client;
  const f = new FormData();
  f.set("id", ID);
  f.set("nom", "Lampe");
  expect(await creerEnvie(f)).toEqual({ ok: true, data: fiche });
  expect(ecritures(fake.appels, "wishlist_items", "insert")[0].payload).toMatchObject({ id: ID });
  expect(ecritures(fake.appels, "wishlist_items", "update")).toHaveLength(1);
});
