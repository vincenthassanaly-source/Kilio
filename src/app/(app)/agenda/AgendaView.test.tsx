import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { addDays } from "date-fns";
import type { ReactNode } from "react";

const actions = vi.hoisted(() => ({
  getTachesAvecRelations: vi.fn(),
  getListes: vi.fn(),
  getTags: vi.fn(),
  getPlanningTravail: vi.fn(),
  getPlanningTravailExceptions: vi.fn(),
  getEvenements: vi.fn(),
  getJoursFeries: vi.fn(),
  recherche: "",
  showToast: vi.fn(),
}));

vi.mock("@/app/actions/taches", () => ({
  getTachesAvecRelations: actions.getTachesAvecRelations,
  getListes: actions.getListes,
  getTags: actions.getTags,
}));
vi.mock("@/app/actions/planning-travail", () => ({
  getPlanningTravail: actions.getPlanningTravail,
  getPlanningTravailExceptions: actions.getPlanningTravailExceptions,
}));
vi.mock("@/app/actions/evenements", () => ({
  getEvenements: actions.getEvenements,
  deleteEvenement: vi.fn(),
}));
vi.mock("@/app/actions/jours-feries", () => ({ getJoursFeries: actions.getJoursFeries }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(actions.recherche),
}));
vi.mock("@/components/toast/toast-store", async (original) => ({
  ...(await original<typeof import("@/components/toast/toast-store")>()),
  showToast: actions.showToast,
}));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("../_accueil/EvenementForm", () => ({ EvenementForm: ({ dateParDefaut }: { dateParDefaut: string }) => <div data-testid="formulaire">{dateParDefaut}</div> }));
vi.mock("./DayView", () => ({
  DayView: ({
    selectedDate,
    onChangeDate,
    tacheEnSurbrillanceId,
  }: {
    selectedDate: Date;
    onChangeDate: (date: Date) => void;
    tacheEnSurbrillanceId: string | null;
  }) => (
    <div>
      <div data-testid="vue-jour">{selectedDate.toDateString()}</div>
      <div data-testid="surbrillance">{tacheEnSurbrillanceId ?? "aucune"}</div>
      <button data-nav-periode="suivant" onClick={() => onChangeDate(new Date(selectedDate.getTime() + 86_400_000))}>
        Jour suivant
      </button>
    </div>
  ),
}));
vi.mock("./WeekView", () => ({ WeekView: () => <div data-testid="vue-semaine" /> }));
vi.mock("./MonthView", () => ({ MonthView: () => <div data-testid="vue-mois" /> }));
vi.mock("./ListView", () => ({ ListView: () => <div data-testid="vue-liste" /> }));

import { AgendaView } from "./AgendaView";
import { memoriserVue } from "./vueMemorisee";
import { makeTache } from "@/test/fixtures";
import { toISODate } from "@/lib/date/iso";

function Wrapper({ children, client }: { children: ReactNode; client: QueryClient }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function rendre() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<AgendaView />, { wrapper: ({ children }) => <Wrapper client={client}>{children}</Wrapper> });
}

beforeEach(() => {
  window.localStorage.clear();
  actions.recherche = "";
  actions.getTachesAvecRelations.mockResolvedValue([]);
  actions.getListes.mockResolvedValue([]);
  actions.getTags.mockResolvedValue([]);
  actions.getPlanningTravail.mockResolvedValue([]);
  actions.getPlanningTravailExceptions.mockResolvedValue([]);
  actions.getEvenements.mockResolvedValue([]);
  actions.getJoursFeries.mockResolvedValue([]);
});

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.clearAllMocks();
});

describe("AgendaView", () => {
  it("affiche la vue Jour par défaut une fois les données chargées", async () => {
    rendre();
    expect(await screen.findByTestId("vue-jour")).toBeTruthy();
    expect(screen.getByRole("group", { name: "Vue de l'agenda" })).toBeTruthy();
  });

  it("change de vue via le sélecteur", async () => {
    rendre();
    await screen.findByTestId("vue-jour");
    fireEvent.click(screen.getByRole("button", { name: "Semaine" }));
    expect(await screen.findByTestId("vue-semaine")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Mois" }));
    expect(await screen.findByTestId("vue-mois")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Liste" }));
    expect(await screen.findByTestId("vue-liste")).toBeTruthy();
  });

  it("affiche l'erreur de chargement avec « Réessayer » quand les tâches échouent", async () => {
    actions.getTachesAvecRelations.mockRejectedValue(new Error("ko"));
    rendre();
    const alerte = await screen.findByRole("alert");
    expect(alerte.textContent).toMatch(/Erreur de chargement de l'agenda/);
    actions.getTachesAvecRelations.mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(screen.getByTestId("vue-jour")).toBeTruthy());
  });

  it("affiche une erreur propre aux événements avec « Réessayer », sans masquer l'agenda", async () => {
    actions.getEvenements.mockRejectedValue(new Error("ko"));
    rendre();
    expect(await screen.findByTestId("vue-jour")).toBeTruthy();
    const alerte = await screen.findByRole("alert");
    expect(alerte.textContent).toMatch(/Événements indisponibles/);
    actions.getEvenements.mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  });

  it("n'affiche pas l'erreur des événements quand tout va bien", async () => {
    rendre();
    await screen.findByTestId("vue-jour");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("lien d'une notification : ouvre le jour de la tâche même si la vue mémorisée est Mois", async () => {
    memoriserVue("mois");
    actions.recherche = "tache=t1";
    actions.getTachesAvecRelations.mockResolvedValue([makeTache({ id: "t1", echeance: "2027-03-04" })]);
    rendre();
    expect((await screen.findByTestId("vue-jour")).textContent).toBe(new Date(2027, 2, 4).toDateString());
  });

  it("date impossible dans le lien : ouvre aujourd'hui au lieu de planter", async () => {
    actions.recherche = "date=2026-13-45";
    rendre();
    expect((await screen.findByTestId("vue-jour")).textContent).toBe(new Date().toDateString());
  });

  it("app laissée ouverte : passe au nouveau jour au retour, sauf si un autre jour est affiché", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date(2026, 11, 22, 23, 30) });
    try {
      rendre();
      expect((await screen.findByTestId("vue-jour")).textContent).toBe(new Date(2026, 11, 22).toDateString());
      vi.setSystemTime(new Date(2026, 11, 23, 7, 0));
      fireEvent(document, new Event("visibilitychange"));
      expect(screen.getByTestId("vue-jour").textContent).toBe(new Date(2026, 11, 23).toDateString());
    } finally {
      vi.useRealTimers();
    }
  });

  it("lien suivi alors que l'agenda est déjà monté (écran gardé en mémoire) : ouvre la bonne date", async () => {
    const { rerender } = rendre();
    await screen.findByTestId("vue-jour");
    fireEvent.click(screen.getByRole("button", { name: "Mois" }));
    await screen.findByTestId("vue-mois");

    actions.recherche = "date=2027-01-12";
    rerender(<AgendaView />);
    expect((await screen.findByTestId("vue-jour")).textContent).toBe(new Date(2027, 0, 12).toDateString());

    // L'URL est nettoyée, puis le même lien est suivi une seconde fois.
    actions.recherche = "";
    rerender(<AgendaView />);
    fireEvent.click(screen.getByRole("button", { name: "Jour suivant" }));
    actions.recherche = "date=2027-01-12";
    rerender(<AgendaView />);
    expect(screen.getByTestId("vue-jour").textContent).toBe(new Date(2027, 0, 12).toDateString());
  });

  it("second lien de tâche : ouvre aussi son jour et la met en surbrillance", async () => {
    actions.recherche = "tache=t1";
    actions.getTachesAvecRelations.mockResolvedValue([
      makeTache({ id: "t1", echeance: "2027-03-04" }),
      makeTache({ id: "t2", echeance: "2027-05-06" }),
    ]);
    const { rerender } = rendre();
    await waitFor(() => expect(screen.getByTestId("surbrillance").textContent).toBe("t1"));
    actions.recherche = "";
    rerender(<AgendaView />);
    actions.recherche = "tache=t2";
    rerender(<AgendaView />);
    await waitFor(() => expect(screen.getByTestId("surbrillance").textContent).toBe("t2"));
    expect(screen.getByTestId("vue-jour").textContent).toBe(new Date(2027, 4, 6).toDateString());
  });

  it("lien vers une tâche supprimée ou sans date : le dit au lieu de ne rien faire", async () => {
    actions.recherche = "tache=disparue";
    rendre();
    await waitFor(() => expect(actions.showToast).toHaveBeenCalledWith(expect.stringMatching(/Tâche introuvable/)));
  });

  it("clavier : « Jour suivant » garde le focus et annonce le nouveau jour", async () => {
    rendre();
    const bouton = await screen.findByRole("button", { name: "Jour suivant" });
    bouton.focus();
    fireEvent.click(bouton);
    const nouveau = screen.getByRole("button", { name: "Jour suivant" });
    expect(nouveau).not.toBe(bouton);
    expect(document.activeElement).toBe(nouveau);
    expect(screen.getAllByRole("status").some((s) => /^\p{Lu}\p{L}+ \d+ /u.test(s.textContent ?? ""))).toBe(true);
  });

  it("depuis la Liste, « Événement » part d'aujourd'hui et non du jour laissé en vue Jour", async () => {
    rendre();
    await screen.findByTestId("vue-jour");
    fireEvent.click(screen.getByRole("button", { name: "Jour suivant" }));
    const ouvrir = () => {
      fireEvent.click(screen.getByRole("button", { name: "Ajouter une tâche ou un événement" }));
      fireEvent.click(screen.getByRole("button", { name: "Événement" }));
    };
    fireEvent.click(screen.getByRole("button", { name: "Liste" }));
    ouvrir();
    expect((await screen.findByTestId("formulaire")).textContent).toBe(toISODate(new Date()));
  });

  it("en vue Jour, « Événement » part du jour affiché", async () => {
    rendre();
    await screen.findByTestId("vue-jour");
    fireEvent.click(screen.getByRole("button", { name: "Jour suivant" }));
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une tâche ou un événement" }));
    fireEvent.click(screen.getByRole("button", { name: "Événement" }));
    expect((await screen.findByTestId("formulaire")).textContent).toBe(toISODate(addDays(new Date(), 1)));
  });

  it("Retour ferme le menu « + » au lieu de quitter l'agenda", async () => {
    rendre();
    await screen.findByTestId("vue-jour");
    fireEvent.click(screen.getByRole("button", { name: "Ajouter une tâche ou un événement" }));
    expect(screen.getByRole("group", { name: "Ajouter" })).toBeTruthy();
    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("group", { name: "Ajouter" })).toBeNull());
  });

  it("ouvert hors ligne : le dit, sans erreur ni « Réessayer » inutile", async () => {
    onlineManager.setOnline(false);
    rendre();
    expect(await screen.findByText(/Pas de connexion : l'agenda s'affichera/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Réessayer" })).toBeNull();
    act(() => onlineManager.setOnline(true));
    expect(await screen.findByTestId("vue-jour")).toBeTruthy();
  });

  it("hors ligne sur un mois jamais chargé : annonce que ses événements manquent", async () => {
    actions.recherche = "date=2026-12-10";
    const { rerender } = rendre();
    await screen.findByTestId("vue-jour");
    await waitFor(() => expect(actions.getEvenements).toHaveBeenCalled());
    onlineManager.setOnline(false);
    actions.recherche = "date=2027-06-10";
    rerender(<AgendaView />);
    expect(await screen.findByText(/les événements de cette période s'afficheront/)).toBeTruthy();
  });
});
