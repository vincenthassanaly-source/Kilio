import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { SeancesCard } from "./SeancesCard";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/actions/seances", () => ({ getSemaineSeances: vi.fn() }));
vi.mock("./EntrainementBouton", () => ({ EntrainementBouton: () => null }));
vi.mock("@/lib/musculation/brouillon", () => ({ lireBrouillon: vi.fn() }));
vi.mock("@/lib/musculation/useBrouillonEnCours", () => ({ useBrouillonEnCours: vi.fn(() => null) }));
vi.mock("@/lib/musculation/cacheLocal", () => ({ routineAvecCache: vi.fn() }));
vi.mock("@/lib/musculation/demarrer", () => ({ demarrerDepuisRoutine: vi.fn() }));

import { lireBrouillon } from "@/lib/musculation/brouillon";
import { routineAvecCache } from "@/lib/musculation/cacheLocal";
import { demarrerDepuisRoutine } from "@/lib/musculation/demarrer";

const TODAY = "2026-12-24";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(lireBrouillon).mockResolvedValue(null);
  vi.mocked(routineAvecCache).mockResolvedValue({ id: "r1" } as never);
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(queryKeys.seancesSemaine(TODAY), {
    groupes: [{ type: "push", faite: false, routines: [{ id: "r1", nom: "Push A", pastille: "A", faite: false, nbExercices: 3 }] }],
    seancesAujourdhui: 0,
  });
  render(
    <QueryClientProvider client={client}>
      <SeancesCard today={TODAY} />
    </QueryClientProvider>
  );
});
afterEach(() => cleanup());

const bouton = () => screen.getByRole("button", { name: "Commencer Push A" });

it("démarre depuis la copie locale, et le bouton resert au retour de la séance", async () => {
  fireEvent.click(bouton());
  await waitFor(() => expect(push).toHaveBeenCalledWith("/musculation/seance"));
  expect(routineAvecCache).toHaveBeenCalledWith("r1");
  expect(demarrerDepuisRoutine).toHaveBeenCalledTimes(1);
  // L'écran quitté garde son état (Cache Components) : il ne doit pas rester bloqué.
  await waitFor(() => expect(bouton()).toBeEnabled());
});

it("séance déjà en cours, pas encore lue à l'écran : reprise, jamais écrasée", async () => {
  vi.mocked(lireBrouillon).mockResolvedValue({ nom: "Pull B" } as never);
  fireEvent.click(bouton());
  await waitFor(() => expect(push).toHaveBeenCalledWith("/musculation/seance"));
  expect(demarrerDepuisRoutine).not.toHaveBeenCalled();
});
