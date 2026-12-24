import { afterEach, describe, expect, it, vi } from "vitest";

const jamais = () => new Promise<never>(() => {});
vi.mock("@/app/actions/musculation", () => ({ getDernieresSeries: vi.fn(), getRecordsExercices: vi.fn() }));
vi.mock("@/lib/offline/db", () => ({ db: { cache_lecture: { get: async () => undefined, put: async () => {} } } }));
vi.mock("./brouillon", () => ({ demarrerBrouillon: vi.fn(async (b: unknown) => b) }));

import { getDernieresSeries, getRecordsExercices } from "@/app/actions/musculation";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { demarrerBrouillon } from "./brouillon";
import { demarrerDepuisRoutine, demarrerSeanceVide } from "./demarrer";

const ROUTINE = {
  id: "33333333-3333-4333-8333-333333333333",
  nom: "Push A",
  typeSeance: null,
  dossierId: null,
  exercices: [
    {
      exerciceId: "11111111-1111-4111-8111-111111111111",
      nom: "Développé couché",
      mode: "poids_reps" as const,
      reposS: 90,
      reposExerciceS: null,
      animation: null,
      series: [{ type: "normale" as const, poids: 80, reps: 8, duree: null, distance: null }],
    },
  ],
};

afterEach(() => vi.useRealTimers());

describe("demarrerDepuisRoutine", () => {
  it("démarre quand même si le réseau de la salle ne répond jamais", async () => {
    vi.useFakeTimers();
    vi.mocked(getDernieresSeries).mockImplementation(jamais);
    vi.mocked(getRecordsExercices).mockImplementation(jamais);

    const demarrage = demarrerDepuisRoutine(ROUTINE);
    await vi.advanceTimersByTimeAsync(5_000);

    expect((await demarrage).exercices).toHaveLength(1);
  });
});

describe("séance déjà en cours", () => {
  it("rend la séance en cours et dit qu'elle n'a pas été remplacée", async () => {
    vi.mocked(demarrerBrouillon).mockResolvedValueOnce({ id: "autre", nom: "Push A" } as never);
    expect((await demarrerSeanceVide()).id).toBe("autre");
    const [toast] = getToasts();
    expect(JSON.stringify(toast)).toContain("« Push A » est déjà en cours");
    dismissToast(toast.id);
  });
});
