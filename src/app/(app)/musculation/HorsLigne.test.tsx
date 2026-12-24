import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));
vi.mock("@/lib/musculation/useBrouillonEnCours", () => ({ useBrouillonEnCours: () => null }));
vi.mock("@/lib/musculation/demarrer", () => ({ demarrerDepuisRoutine: vi.fn(), exerciceDepuisCatalogue: vi.fn() }));
vi.mock("./seance/SelecteurExercices", () => ({ SelecteurExercices: () => null }));
vi.mock("@/lib/musculation/cacheLocal", () => ({ routinesAvecCache: vi.fn(), routineAvecCache: vi.fn() }));
vi.mock("@/app/actions/musculation", () => ({ getEntrainement: vi.fn(), enregistrerEntrainement: vi.fn() }));
vi.mock("@/lib/musculation/brouillon", () => ({
  EVENEMENT_SEANCE_EN_ATTENTE: "en-attente",
  EVENEMENT_FILE_SEANCES_MAJ: "file-maj",
  ajusterDureeSeanceEnAttente: vi.fn(),
  lireSeancesEnAttente: vi.fn(),
  supprimerSeanceEnAttente: vi.fn(),
  synchroniserSeances: vi.fn(),
}));

import { getEntrainement } from "@/app/actions/musculation";
import { lireSeancesEnAttente, synchroniserSeances } from "@/lib/musculation/brouillon";
import { routinesAvecCache } from "@/lib/musculation/cacheLocal";
import { EditionEntrainement } from "./historique/EditionEntrainement";
import { RoutinesSection } from "./RoutinesSection";
import { SeancesBloquees } from "./SeancesBloquees";

let client: QueryClient;
const monter = (ui: React.ReactElement) => render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.clearAllMocks();
});

describe("réseau perdu pendant que l'app est ouverte", () => {
  it("les routines gardées sur le téléphone restent affichées", async () => {
    vi.mocked(routinesAvecCache).mockResolvedValue({
      dossiers: [],
      routines: [{ id: "r1", nom: "Push A", typeSeance: "PUSH", dossierId: null, nbExercices: 3 }],
    });
    onlineManager.setOnline(false);
    monter(<RoutinesSection />);
    expect(await screen.findByRole("button", { name: "Démarrer la routine Push A" })).toBeTruthy();
  });

  it("une séance illisible sans réseau n'est pas dite « introuvable »", async () => {
    vi.mocked(getEntrainement).mockRejectedValue(new TypeError("Failed to fetch"));
    onlineManager.setOnline(false);
    monter(<EditionEntrainement id="e1" />);
    expect(await screen.findByText("Chargement impossible")).toBeTruthy();
    expect(screen.queryByText("Séance introuvable")).toBeNull();
  });
});

it("une relecture qui échoue n'efface pas la correction en cours de saisie", async () => {
  vi.mocked(getEntrainement).mockResolvedValueOnce({
    id: "e1", titre: "Push", date: "2026-12-20", debutA: "2026-12-20T10:00:00.000Z", finA: "2026-12-20T11:00:00.000Z",
    dureeS: 3600, routineId: null, typeSeance: null, exercices: [],
  });
  monter(<EditionEntrainement id="e1" />);
  fireEvent.change(await screen.findByLabelText("Nom"), { target: { value: "Push corrigé" } });
  vi.mocked(getEntrainement).mockRejectedValue(new TypeError("Failed to fetch"));
  await act(() => client.refetchQueries().catch(() => {}));
  expect((screen.getByLabelText("Nom") as HTMLInputElement).value).toBe("Push corrigé");
});

describe("SeancesBloquees", () => {
  const seance = (erreur: string | null) => ({ id: "s1", nom: "Push A", debutA: "2026-12-22T10:00:00.000Z", erreur });

  it("dit qu'une séance attend le réseau, sans proposer de la supprimer, puis s'efface une fois envoyée", async () => {
    vi.mocked(lireSeancesEnAttente).mockResolvedValue([seance(null)]);
    const { container } = monter(<SeancesBloquees />);
    expect((await screen.findByRole("status")).textContent).toContain("« Push A » est gardée sur ton téléphone");
    expect(screen.queryByRole("button")).toBeNull();
    vi.mocked(lireSeancesEnAttente).mockResolvedValue([]);
    await act(async () => void window.dispatchEvent(new Event("file-maj")));
    expect(container.textContent).toBe("");
  });

  it("une séance refusée peut être renvoyée", async () => {
    vi.mocked(lireSeancesEnAttente).mockResolvedValue([seance("Un exercice de la séance n'existe plus dans le catalogue.")]);
    vi.mocked(synchroniserSeances).mockResolvedValue({ envoyees: 0, restantes: 1, refus: ["non"] });
    monter(<SeancesBloquees />);
    const reessayer = await screen.findByRole("button", { name: "Réessayer l'envoi" });
    await act(async () => reessayer.click());
    expect(synchroniserSeances).toHaveBeenCalledTimes(1);
  });
});
