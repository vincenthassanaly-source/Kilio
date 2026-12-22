import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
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
vi.mock("next/dynamic", () => ({ default: () => () => null }));
vi.mock("../_accueil/EvenementForm", () => ({ EvenementForm: () => null }));
vi.mock("./DayView", () => ({ DayView: ({ selectedDate }: { selectedDate: Date }) => <div data-testid="vue-jour">{selectedDate.toDateString()}</div> }));
vi.mock("./WeekView", () => ({ WeekView: () => <div data-testid="vue-semaine" /> }));
vi.mock("./MonthView", () => ({ MonthView: () => <div data-testid="vue-mois" /> }));
vi.mock("./ListView", () => ({ ListView: () => <div data-testid="vue-liste" /> }));

import { AgendaView } from "./AgendaView";
import { memoriserVue } from "./vueMemorisee";
import { makeTache } from "@/test/fixtures";

function Wrapper({ children, client }: { children: ReactNode; client: QueryClient }) {
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function rendre() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<AgendaView />, { wrapper: ({ children }) => <Wrapper client={client}>{children}</Wrapper> });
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
});
