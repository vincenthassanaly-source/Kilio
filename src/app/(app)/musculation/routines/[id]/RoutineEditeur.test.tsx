import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));
vi.mock("../../seance/SelecteurExercices", () => ({ SelecteurExercices: () => null }));
vi.mock("@/app/actions/musculation", () => ({
  enregistrerRoutine: vi.fn(),
  getRoutine: vi.fn(),
  getRoutines: vi.fn().mockResolvedValue({ dossiers: [], routines: [] }),
  supprimerRoutine: vi.fn(),
}));

import { getRoutine } from "@/app/actions/musculation";
import { RoutineEditeur } from "./RoutineEditeur";

const exercice = (n: number, nom: string) => ({
  exerciceId: `1111111${n}-1111-4111-8111-111111111111`,
  nom,
  mode: "poids_reps",
  reposS: 90,
  reposExerciceS: null,
  animation: null,
  series: [{ type: "normale", poids: 80, reps: 8, duree: null, distance: null }],
});
const routine = (nom: string) => ({
  id: "r1",
  nom,
  typeSeance: null,
  dossierId: null,
  exercices: [exercice(1, "Développé couché"), exercice(2, "Dips")],
});

afterEach(cleanup);

// La routine vient d'être mise à jour depuis une séance : le formulaire rouvert
// montrait l'ancienne version, et l'enregistrer écrasait la nouvelle.
it("rouvre toujours la routine telle qu'elle est enregistrée, jamais une copie périmée", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } });
  const monter = () =>
    render(
      <QueryClientProvider client={client}>
        <RoutineEditeur routineId="r1" />
      </QueryClientProvider>,
    );
  vi.mocked(getRoutine).mockResolvedValue(routine("Push A") as never);
  const { unmount } = monter();
  await screen.findByDisplayValue("Push A");
  unmount();
  await act(async () => {
    await new Promise((r) => setTimeout(r, 5));
  });

  vi.mocked(getRoutine).mockResolvedValue(routine("Push B") as never);
  monter();
  expect(await screen.findByDisplayValue("Push B")).toBeTruthy();
});
