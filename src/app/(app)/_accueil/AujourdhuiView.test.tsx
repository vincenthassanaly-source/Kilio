import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Evenement } from "@/app/actions/evenements";
import { getToasts } from "@/components/toast/toast-store";
import { masquerElement, reafficherElement } from "@/lib/actions/elementsMasques";
import { queryKeys } from "@/lib/query/keys";
import { makeTache } from "@/test/fixtures";
import { AujourdhuiView } from "./AujourdhuiView";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("../QuickAddFab", () => ({ QuickAddFab: () => null }));
vi.mock("@/components/TransitionLink", () => ({ TransitionLink: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
vi.mock("./useHeureCourante", () => ({ useHeureCourante: () => "08:00" }));

const enAttente = () => new Promise<never>(() => {});
vi.mock("@/app/actions/evenements", () => ({
  getEvenements: vi.fn(),
  deleteEvenement: vi.fn(),
  updateEvenement: vi.fn(),
  createEvenement: vi.fn(),
}));
vi.mock("@/app/actions/taches", () => ({
  getTachesAvecRelations: vi.fn(),
  getListes: vi.fn(),
  getTags: vi.fn(),
  planifierTache: vi.fn(),
  restaurerPlanification: vi.fn(),
}));
vi.mock("@/lib/offline/queue", () => ({ enqueueAction: vi.fn(), isNetworkError: () => false }));
vi.mock("@/app/actions/planning-travail", () => ({ getPlanningTravail: vi.fn(), getPlanningTravailExceptions: vi.fn() }));
vi.mock("@/app/actions/jours-feries", () => ({ getJoursFeries: vi.fn() }));
vi.mock("@/app/actions/jours-libres", () => ({ getJoursLibresAutour: vi.fn(), poserJourLibre: vi.fn(), retirerJourLibre: vi.fn() }));
vi.mock("@/app/actions/journal", () => ({ getResumeNutritionJour: vi.fn() }));
vi.mock("@/app/actions/habitudes", () => ({ getHabitudesDuJour: vi.fn(), enregistrerEntreeHabitude: vi.fn() }));
vi.mock("@/app/actions/seances", () => ({ getSemaineSeances: vi.fn() }));
vi.mock("@/app/actions/sante", () => ({ getMesuresRecentes: vi.fn(), enregistrerMesure: vi.fn() }));
vi.mock("@/app/actions/entrainement", () => ({ setJourEntrainement: vi.fn() }));

import { getEvenements } from "@/app/actions/evenements";

const TODAY = "2026-12-24";
const evenement = (o: Partial<Evenement> = {}) =>
  ({
    id: "e1",
    titre: "Dentiste",
    date: TODAY,
    heure: "09:00:00",
    heure_fin: "10:00:00",
    toute_la_journee: false,
    notes: null,
    rappel_minutes: null,
    recurrence_frequence: null,
    recurrence_fin: null,
    ...o,
  }) as Evenement;

const habitude = { id: "h1", nom: "Lire", type: "boolean", icone: null, frequence_hebdo: null, valeur_cible: null, unite: null, streak: 0, faitsCetteSemaine: 0, entreeDuJour: null };

/** `donnees` : ce qui est déjà en mémoire ; le reste est à lire. */
function monter({ evenements, taches = [makeTache({ titre: "Facture", echeance: TODAY })], tout = true }: { evenements?: Evenement[]; taches?: ReturnType<typeof makeTache>[]; tout?: boolean }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  if (tout) {
    client.setQueryData(queryKeys.taches, taches);
    client.setQueryData(queryKeys.planningTravail, []);
    client.setQueryData(queryKeys.planningTravailExceptions, []);
    client.setQueryData(queryKeys.habitudes(TODAY), [habitude]);
  }
  if (evenements) client.setQueryData(queryKeys.evenementsDuJour(TODAY), evenements);
  render(
    <QueryClientProvider client={client}>
      <AujourdhuiView today={TODAY} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getEvenements).mockImplementation(enAttente);
  // La grille cale son défilement à l'ouverture.
  Element.prototype.scrollTo ??= () => {};
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  reafficherElement("evenement", "e1");
  reafficherElement("habitude", "h1");
});

async function supprimer() {
  fireEvent.click(screen.getByRole("button", { name: /Dentiste, événement/ }));
  fireEvent.click(await screen.findByRole("button", { name: "Supprimer" }));
}

describe("AujourdhuiView : supprimer un événement", () => {
  it("événement répété : le message dit que toutes ses dates partent", async () => {
    monter({ evenements: [evenement({ recurrence_frequence: "hebdomadaire" })] });
    await supprimer();
    expect(getToasts().at(-1)?.text).toBe("« Dentiste » supprimé, avec toutes ses dates");
    expect(screen.queryByRole("button", { name: /Dentiste, événement/ })).toBeNull();
    act(() => getToasts().at(-1)!.action!.onAction());
    expect(screen.getByRole("button", { name: /Dentiste, événement/ })).toBeTruthy();
  });

  it("événement simple : message inchangé", async () => {
    monter({ evenements: [evenement()] });
    await supprimer();
    expect(getToasts().at(-1)?.text).toBe("« Dentiste » supprimé");
    act(() => getToasts().at(-1)!.action!.onAction());
  });
});

describe("AujourdhuiView : lectures manquantes", () => {
  it("agenda en cours de lecture : ni « rien de prévu », ni créneau, ni plan", () => {
    monter({});
    expect(screen.queryByText(/Plus rien de prévu/)).toBeNull();
    expect(screen.queryByText(/^Libre/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Plan du jour/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Planifier « Facture »" }));
    expect(screen.getByText(/créneaux s'afficheront/)).toBeTruthy();
    expect(screen.queryByText(/Aucun trou libre/)).toBeNull();
  });

  it("agenda en échec : un message et « Réessayer », sans affirmer que la journée est libre", async () => {
    vi.mocked(getEvenements).mockRejectedValue(new Error("boum"));
    monter({});
    expect(await screen.findByText("Agenda indisponible pour le moment.")).toBeTruthy();
    expect(screen.queryByText(/Plus rien de prévu/)).toBeNull();
    vi.mocked(getEvenements).mockResolvedValue([evenement()]);
    const alerte = screen.getByText("Agenda indisponible pour le moment.").closest<HTMLElement>('[role="alert"]')!;
    fireEvent.click(within(alerte).getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByRole("button", { name: /Dentiste, événement/ })).toBeTruthy();
  });

  it("hors ligne sans rien en mémoire : chaque carte le dit, aucune n'affirme « rien » ou « 0 »", () => {
    onlineManager.setOnline(false);
    monter({ tout: false });
    for (const quoi of ["Ta journée", "Tes tâches", "Tes habitudes", "Tes repas", "Tes séances", "Tes jours libres"]) {
      expect(screen.getByText(new RegExp(`Pas de connexion. ${quoi} se charger`))).toBeTruthy();
    }
    expect(screen.queryByText(/rien de prévu|Aucune habitude|0 kcal/i)).toBeNull();
  });

  it("journée lue et vide : la frise se replie comme avant", () => {
    monter({ evenements: [] });
    expect(screen.getByText(/Plus rien de prévu aujourd'hui · libre jusqu'à 22:00/)).toBeTruthy();
  });
});

it("une habitude en cours d'archivage n'est plus proposée à cocher", async () => {
  monter({ evenements: [] });
  expect(screen.getByRole("button", { name: /Lire/ })).toBeTruthy();
  act(() => masquerElement("habitude", "h1"));
  await waitFor(() => expect(screen.queryByRole("button", { name: /Lire/ })).toBeNull());
});
