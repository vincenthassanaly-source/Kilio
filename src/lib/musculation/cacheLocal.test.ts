import { beforeEach, describe, expect, it, vi } from "vitest";

const magasin = new Map<string, { cle: string; valeur: unknown }>();

vi.mock("@/lib/offline/db", () => ({
  db: {
    cache_lecture: {
      get: async (cle: string) => magasin.get(cle),
      put: async (ligne: { cle: string; valeur: unknown }) => {
        magasin.set(ligne.cle, ligne);
      },
    },
  },
}));
vi.mock("@/app/actions/musculation", () => ({ getExercices: vi.fn(), getRoutine: vi.fn(), getRoutines: vi.fn(), getDernieresSeries: vi.fn(), getRecordsExercices: vi.fn() }));

import { getDernieresSeries, getRecordsExercices, getRoutine, getRoutines } from "@/app/actions/musculation";
import { avecCacheLocal, memoriserReperes, reperesAvecCache, routineAvecCache, routinesAvecCache } from "./cacheLocal";
import { basculerSerie, creerBrouillon } from "./seance";

describe("avecCacheLocal", () => {
  beforeEach(() => magasin.clear());

  it("sert le réseau et garde une copie", async () => {
    await expect(avecCacheLocal("a", async () => [1, 2])).resolves.toEqual([1, 2]);
    expect(magasin.get("musculation:a")?.valeur).toEqual([1, 2]);
  });

  it("sans copie, l'erreur réseau remonte", async () => {
    await expect(
      avecCacheLocal("a", async () => {
        throw new Error("Failed to fetch");
      }),
    ).rejects.toThrow("Failed to fetch");
  });

  it("avec une copie, une erreur réseau sert la copie", async () => {
    magasin.set("musculation:a", { cle: "musculation:a", valeur: ["copie"] });
    await expect(
      avecCacheLocal("a", async () => {
        throw new Error("Failed to fetch");
      }),
    ).resolves.toEqual(["copie"]);
  });

  it("avec une copie, un réseau trop lent sert la copie", async () => {
    magasin.set("musculation:a", { cle: "musculation:a", valeur: ["copie"] });
    const lent = () => new Promise<string[]>((resolve) => setTimeout(() => resolve(["reseau"]), 200));
    await expect(avecCacheLocal("a", lent, 10)).resolves.toEqual(["copie"]);
  });

  it("ne garde pas un résultat null (introuvable)", async () => {
    await avecCacheLocal("a", async () => null);
    expect(magasin.has("musculation:a")).toBe(false);
  });
});

describe("repères des exercices (dernière séance, records)", () => {
  const serie = (poids: number, reps: number) => ({ poids, reps, duree: null, distance: null });
  const record = (valeur: number) => ({ valeur, date: "2026-12-01" });
  const RECORDS = {
    poidsMax: record(80), e1rmMax: record(100), volumeSerieMax: null, volumeSeanceMax: null, repsMax: record(8), dureeMax: null, distanceMax: null,
  };

  beforeEach(() => {
    magasin.clear();
    vi.mocked(getDernieresSeries).mockReset().mockResolvedValue({ a: [serie(80, 8)] });
    vi.mocked(getRecordsExercices).mockReset().mockResolvedValue({ a: RECORDS });
  });

  it("hors ligne, resservent la dernière lecture", async () => {
    await reperesAvecCache(["a"]);
    await vi.waitFor(() => expect(magasin.has("musculation:reperes:a")).toBe(true));
    vi.mocked(getDernieresSeries).mockRejectedValue(new TypeError("Failed to fetch"));
    vi.mocked(getRecordsExercices).mockRejectedValue(new TypeError("Failed to fetch"));
    expect((await reperesAvecCache(["a"])).a).toEqual({ precedent: [serie(80, 8)], records: RECORDS });
  });

  it("des records qui ne répondent pas ne privent pas du « Précédent »", async () => {
    vi.mocked(getRecordsExercices).mockReturnValue(new Promise(() => {}));
    expect((await reperesAvecCache(["a", "b"], 10)).a).toEqual({ precedent: [serie(80, 8)], records: null });
  });

  it("une séance terminée sans réseau sert de repère à la suivante, records compris", async () => {
    let b = creerBrouillon({
      nom: "Push",
      routineId: null,
      maintenant: "2026-12-22T10:00:00.000Z",
      exercices: [{ exerciceId: "a", nom: "Banc", mode: "poids_reps", reposS: 90, nbSeries: 2, precedent: [serie(90, 5)], records: RECORDS }],
    });
    b = basculerSerie(b, b.exercices[0].cle, b.exercices[0].series[0].id, "2026-12-22T10:05:00.000Z");
    await memoriserReperes(b);
    vi.mocked(getDernieresSeries).mockRejectedValue(new TypeError("Failed to fetch"));
    vi.mocked(getRecordsExercices).mockRejectedValue(new TypeError("Failed to fetch"));
    const { a } = await reperesAvecCache(["a"]);
    expect(a.precedent).toEqual([{ ...serie(90, 5), vitesse: null }]);
    expect(a.records?.poidsMax).toEqual({ valeur: 90, date: "2026-12-22" });
    expect(a.records?.repsMax).toEqual(record(8));
  });
});

it("le préchargement des routines s'efface dès qu'on lance une séance", async () => {
  magasin.clear();
  const routine = (id: string) => ({ id, nom: id, typeSeance: null, dossierId: null, exercices: [] });
  vi.mocked(getRoutines).mockResolvedValue({
    dossiers: [],
    routines: ["r1", "r2", "r3"].map((id) => ({ id, nom: id, typeSeance: null, dossierId: null, nbExercices: 1 })),
  });
  let repondre = () => {};
  vi.mocked(getRoutine).mockImplementation((id) => new Promise((resolve) => (repondre = () => resolve(routine(id)))));
  await routinesAvecCache();
  await vi.waitFor(() => expect(getRoutine).toHaveBeenCalledTimes(1));
  const premiere = repondre;
  const lancee = routineAvecCache("r3");
  await vi.waitFor(() => expect(getRoutine).toHaveBeenCalledTimes(2));
  premiere();
  repondre();
  expect((await lancee)?.id).toBe("r3");
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(vi.mocked(getRoutine).mock.calls.map(([id]) => id)).toEqual(["r1", "r3"]);
});
