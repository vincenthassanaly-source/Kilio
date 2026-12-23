// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxSupabase, type Repondre } from "@/test/fake-supabase";

const etat = vi.hoisted(() => ({ client: null as unknown, fiche: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), cacheLife: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));
vi.mock("@/lib/films/tmdb", async (original) => ({ ...(await original<object>()), ficheEnCache: etat.fiche }));

import { ajouterALaListe, changerStatutFilm, getWatchlist, restaurerDansLaListe, retirerDeLaListe } from "./films";

const FILM = { id: 603, media: "film" as const, titre: "Matrix", annee: 1999, affiche: "/a.jpg" };

function brancher(repondre?: Repondre) {
  const fake = fauxSupabase(repondre);
  etat.client = fake.client;
  return fake;
}

beforeEach(() => {
  vi.clearAllMocks();
  etat.fiche.mockResolvedValue({ genreIds: [28], note: 8.2, dispo: null });
});

describe("changerStatutFilm", () => {
  it("signale un titre qui n'est plus dans la liste au lieu d'annoncer une réussite", async () => {
    brancher(() => ({ data: [] }));
    expect(await changerStatutFilm("film", 603, "vu")).toEqual({ ok: false, error: "Ce titre n'est plus dans ta liste." });
  });

  it("réussit quand une ligne a changé", async () => {
    brancher(() => ({ data: [{ tmdb_id: 603 }] }));
    expect((await changerStatutFilm("film", 603, "vu")).ok).toBe(true);
  });
});

describe("retirer puis annuler", () => {
  it("rend les dates de la ligne retirée", async () => {
    brancher(() => ({ data: [{ created_at: "2026-01-02T10:00:00Z", vu_le: null }] }));
    expect(await retirerDeLaListe("film", 603)).toEqual({ ok: true, data: { ajouteLe: "2026-01-02T10:00:00Z", vuLe: null } });
  });

  it("remet le titre avec son statut et ses dates, en une seule écriture", async () => {
    const fake = brancher();
    const r = await restaurerDansLaListe(FILM, "vu", { ajouteLe: "2026-01-02T10:00:00Z", vuLe: "2026-02-03T10:00:00Z" });
    expect(r.ok).toBe(true);
    const ecritures = fake.appels.filter((a) => a.action !== "select");
    expect(ecritures).toHaveLength(1);
    expect(ecritures[0].payload).toMatchObject({ tmdb_id: 603, statut: "vu", created_at: "2026-01-02T10:00:00Z", vu_le: "2026-02-03T10:00:00Z" });
  });

  it("ignore des dates invalides", async () => {
    const fake = brancher();
    await restaurerDansLaListe(FILM, "a_voir", { ajouteLe: "hier", vuLe: null });
    expect(fake.appels[0].payload).not.toHaveProperty("created_at");
  });
});

describe("TMDB en panne", () => {
  it("ajoute quand même le titre, sans genres ni note", async () => {
    etat.fiche.mockRejectedValue(new Error("panne"));
    const fake = brancher();
    expect((await ajouterALaListe(FILM)).ok).toBe(true);
    expect(fake.appels[0].payload).toMatchObject({ titre: "Matrix", genres: null, note: null });
  });

  it("affiche quand même la liste, disponibilité inconnue", async () => {
    etat.fiche.mockRejectedValue(new Error("panne"));
    brancher((a) =>
      a.table === "films_watchlist"
        ? { data: [{ tmdb_id: 603, media: "film", titre: "Matrix", annee: 1999, affiche: null, statut: "a_voir", created_at: "2026-01-02T10:00:00Z" }] }
        : { data: [] }
    );
    const r = await getWatchlist("film");
    expect(r.ok && r.data.films).toMatchObject([{ id: 603, dispo: null, genres: null }]);
  });
});
