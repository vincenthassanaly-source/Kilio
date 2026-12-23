import { afterEach, describe, expect, it, vi } from "vitest";

const jamais = () => new Promise<never>(() => {});
vi.mock("@/app/actions/musculation", () => ({ getDernieresSeries: vi.fn(), getRecordsExercices: vi.fn() }));
vi.mock("./brouillon", () => ({ ecrireBrouillon: vi.fn().mockResolvedValue(undefined) }));

import { getDernieresSeries, getRecordsExercices } from "@/app/actions/musculation";
import { demarrerDepuisRoutine } from "./demarrer";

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
