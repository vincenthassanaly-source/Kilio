import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { TacheAvecRelations } from "@/app/actions/taches";
import { getToasts } from "@/components/toast/toast-store";
import { queryKeys } from "@/lib/query/keys";
import { makeTache } from "@/test/fixtures";
import { DashboardTaskItem } from "./DashboardTaskItem";

vi.mock("@/app/actions/taches", () => ({ setTacheFait: vi.fn(), annulerCochage: vi.fn() }));
vi.mock("@/lib/offline/queue", () => ({ enqueueAction: vi.fn(), isNetworkError: () => false }));
vi.mock("@/lib/offline/perimees", () => ({ oublierActionsPerimees: vi.fn() }));
import { annulerCochage, setTacheFait } from "@/app/actions/taches";

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(annulerCochage).mockResolvedValue({ ok: true, data: undefined });
});
afterEach(() => cleanup());

function monter(taches: TacheAvecRelations[]) {
  const client = new QueryClient();
  client.setQueryData(queryKeys.taches, taches);
  render(
    <QueryClientProvider client={client}>
      {taches.map((t) => (
        <DashboardTaskItem key={t.id} id={t.id} titre={t.titre} heure={null} fait={t.fait} echeance={t.echeance} />
      ))}
    </QueryClientProvider>
  );
  return client;
}
const cocher = (titre: string) => fireEvent.click(screen.getByRole("button", { name: `Marquer « ${titre} » comme fait` }));

async function cocherPuisAnnuler(tache: TacheAvecRelations) {
  vi.mocked(setTacheFait).mockResolvedValue(undefined);
  monter([tache]);
  cocher(tache.titre);
  await waitFor(() => expect(getToasts().at(-1)?.text).toBe(`« ${tache.titre} » faite`));
  act(() => getToasts().at(-1)!.action!.onAction());
  await waitFor(() => expect(annulerCochage).toHaveBeenCalled());
}

it("annuler une tâche simple ne renvoie pas son échéance (son rappel repartirait)", async () => {
  await cocherPuisAnnuler(makeTache({ id: "a", titre: "Facture", echeance: "2026-12-24" }));
  expect(annulerCochage).toHaveBeenCalledWith("a", false);
});

it("annuler une récurrente rétablit échéance, sous-tâches cochées et jour du mois", async () => {
  await cocherPuisAnnuler(
    makeTache({
      id: "b",
      titre: "Loyer",
      echeance: "2027-02-28",
      recurrence_frequence: "mensuel",
      recurrence_jour: 31,
      sous_taches: [
        { id: "s1", fait: true },
        { id: "s2", fait: false },
      ] as TacheAvecRelations["sous_taches"],
    })
  );
  expect(annulerCochage).toHaveBeenCalledWith("b", false, "2027-02-28", ["s1"], 31);
});

it("deux coches rapprochées : pas de relecture tant que la seconde est en vol", async () => {
  let finirB!: () => void;
  vi.mocked(setTacheFait).mockImplementation((id) => (id === "a" ? Promise.resolve() : new Promise<void>((r) => (finirB = r))));
  const client = monter([makeTache({ id: "a", titre: "Un" }), makeTache({ id: "b", titre: "Deux" })]);
  cocher("Deux");
  await waitFor(() => expect(finirB).toBeTypeOf("function"));
  cocher("Un");
  await waitFor(() => expect(client.isMutating()).toBe(1));
  expect(client.getQueryState(queryKeys.taches)!.isInvalidated).toBe(false);
  await act(async () => finirB());
  await waitFor(() => expect(client.getQueryState(queryKeys.taches)!.isInvalidated).toBe(true));
});
