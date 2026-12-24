import { Activity } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissToast, getToasts } from "@/components/toast/toast-store";

const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace }) }));
vi.mock("./SelecteurExercices", () => ({ SelecteurExercices: () => null }));
vi.mock("@/lib/musculation/useWakeLock", () => ({ useWakeLock: () => {} }));
vi.mock("@/lib/musculation/rappelRepos", () => ({ synchroniserRappelRepos: vi.fn() }));
vi.mock("@/lib/musculation/demarrer", () => ({ exerciceSansReperes: vi.fn() }));
vi.mock("@/lib/musculation/cacheLocal", () => ({ memoriserReperes: vi.fn(), reperesAvecCache: vi.fn() }));
vi.mock("@/lib/musculation/brouillon", () => ({
  ecrireBrouillon: vi.fn(),
  effacerBrouillon: vi.fn(),
  lireBrouillonSecurise: vi.fn(),
  synchroniserSeances: vi.fn(),
  terminerSeance: vi.fn(),
}));

import {
  ecrireBrouillon,
  effacerBrouillon,
  lireBrouillonSecurise,
  synchroniserSeances,
  terminerSeance,
} from "@/lib/musculation/brouillon";
import { SeanceView } from "./SeanceView";

const debut = new Date(Date.now() - 30 * 60_000).toISOString();
const serie = (n: number, fait: boolean) => ({
  id: `1111111${n}-1111-4111-8111-111111111111`,
  type: "normale",
  poids: 80,
  reps: 8,
  duree: null,
  distance: null,
  fait,
  faitA: fait ? debut : null,
});
const SEANCE = {
  id: "22222222-2222-4222-8222-222222222222",
  nom: "Push A",
  debutA: debut,
  routineId: null,
  typeSeance: null,
  repos: null,
  exercices: [
    {
      cle: "e",
      exerciceId: "33333333-3333-4333-8333-333333333333",
      nom: "Développé couché",
      mode: "poids_reps",
      reposS: 90,
      reposExerciceS: null,
      animation: null,
      precedent: [],
      series: [serie(1, true), serie(2, false)],
    },
  ],
};

async function ouvrir() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SeanceView />
    </QueryClientProvider>,
  );
  await screen.findByLabelText("Nom de la séance");
}

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  vi.mocked(lireBrouillonSecurise).mockResolvedValue({ statut: "ok", brouillon: SEANCE as never });
  vi.mocked(ecrireBrouillon).mockResolvedValue(undefined);
  vi.mocked(effacerBrouillon).mockResolvedValue(undefined);
  vi.mocked(terminerSeance).mockResolvedValue(undefined);
  vi.mocked(synchroniserSeances).mockResolvedValue({ envoyees: 1, restantes: 0, refus: [] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const t of [...getToasts()]) dismissToast(t.id);
  vi.clearAllMocks();
});

describe("SeanceView : fin de séance", () => {
  it("un double tap sur « Terminer et enregistrer » n'enregistre qu'une fois", async () => {
    await ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Terminer" }));
    const confirmer = await screen.findByRole("button", { name: "Terminer et enregistrer" });
    await act(async () => {
      confirmer.click();
      confirmer.click();
    });
    expect(terminerSeance).toHaveBeenCalledTimes(1);
  });

  it("reste utilisable et le dit quand la séance n'a pas pu être supprimée du téléphone", async () => {
    vi.mocked(effacerBrouillon).mockRejectedValue(new Error("Dexie"));
    await ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Quitter" }));
    const quitter = await screen.findByRole("button", { name: "Quitter sans enregistrer" });
    await act(async () => quitter.click());
    expect(getToasts().some((t) => /n'a pas pu être supprimée/.test(JSON.stringify(t)))).toBe(true);

    // Les modifications suivantes sont de nouveau écrites sur le téléphone.
    vi.mocked(ecrireBrouillon).mockClear();
    fireEvent.change(screen.getByLabelText("Nom de la séance"), { target: { value: "Push B" } });
    expect(ecrireBrouillon).toHaveBeenCalled();
  });

  it("n'attend pas sans fin un serveur qui ne répond pas", async () => {
    vi.mocked(synchroniserSeances).mockReturnValue(new Promise(() => {}));
    await ouvrir();
    fireEvent.click(screen.getByRole("button", { name: "Terminer" }));
    const confirmer = await screen.findByRole("button", { name: "Terminer et enregistrer" });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    await act(async () => {
      confirmer.click();
      await vi.advanceTimersByTimeAsync(10_500);
    });
    expect(replace).toHaveBeenCalledWith("/musculation");
  });
});

// Next (cacheComponents) garde l'écran quitté en vie dans un <Activity> caché.
it("la séance suivante, rouverte dans le même écran, est sauvegardée et peut être terminée", async () => {
  const client = new QueryClient();
  const ecran = (mode: "visible" | "hidden") => (
    <QueryClientProvider client={client}>
      <Activity mode={mode}>
        <SeanceView />
      </Activity>
    </QueryClientProvider>
  );
  const { rerender } = render(ecran("visible"));
  await screen.findByLabelText("Nom de la séance");
  fireEvent.click(screen.getByRole("button", { name: "Terminer" }));
  const confirmer = await screen.findByRole("button", { name: "Terminer et enregistrer" });
  await act(async () => confirmer.click());
  rerender(ecran("hidden"));

  vi.mocked(ecrireBrouillon).mockClear();
  vi.mocked(lireBrouillonSecurise).mockResolvedValue({ statut: "ok", brouillon: { ...SEANCE, id: "suivante", nom: "Pull A" } as never });
  rerender(ecran("visible"));
  await vi.waitFor(() => expect((screen.getByLabelText("Nom de la séance") as HTMLInputElement).value).toBe("Pull A"));
  // Jamais l'ancienne séance : elle réapparaîtrait comme « en cours » après avoir été terminée.
  expect(vi.mocked(ecrireBrouillon).mock.calls.every(([b]) => b.id === "suivante")).toBe(true);

  fireEvent.click(screen.getByRole("button", { name: "Valider la série 2" }));
  expect(vi.mocked(ecrireBrouillon).mock.lastCall?.[0].exercices[0].series.every((s) => s.fait)).toBe(true);
  await act(async () => screen.getByRole("button", { name: "Terminer" }).click());
  expect(vi.mocked(terminerSeance).mock.lastCall?.[0].id).toBe("suivante");
});
