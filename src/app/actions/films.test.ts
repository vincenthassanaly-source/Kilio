// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ecritures, fauxSupabase, type Repondre } from "@/test/fake-supabase";

const etat = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));

import { restaurerDansLaListe, retirerDeLaListe } from "./films";

const brancher = (r?: Repondre) => {
  const fake = fauxSupabase(r);
  etat.client = fake.client;
  return fake;
};
const FILM = { id: 42, media: "film" as const, titre: "Dune", annee: 2021, affiche: null };

beforeEach(() => vi.stubEnv("TMDB_API_KEY", ""));

describe("retirer puis annuler", () => {
  it("rend la ligne retirée", async () => {
    brancher(() => ({ data: { statut: "vu", created_at: "2026-01-01T00:00:00Z", vu_le: "2026-02-01T00:00:00Z" } }));
    expect(await retirerDeLaListe("film", 42)).toEqual({
      ok: true,
      data: { statut: "vu", ajouteLe: "2026-01-01T00:00:00Z", vuLe: "2026-02-01T00:00:00Z" },
    });
  });

  it("remet le statut et les dates d'origine", async () => {
    const fake = brancher();
    await restaurerDansLaListe(FILM, { statut: "vu", ajouteLe: "2026-01-01T00:00:00Z", vuLe: "2026-02-01T00:00:00Z" });
    expect(ecritures(fake.appels, "films_watchlist", "update")[0].payload).toEqual({
      statut: "vu", vu_le: "2026-02-01T00:00:00Z", created_at: "2026-01-01T00:00:00Z",
    });
  });
});
