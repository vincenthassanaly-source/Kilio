import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { getTachesAvecRelations } from "@/app/actions/taches";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { RevueView } from "./RevueView";
import { queryKeys } from "@/lib/query/keys";
import { makeTache } from "@/test/fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn(), back: vi.fn() }),
  usePathname: () => "/revue",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/app/actions/evenements", () => ({ getEvenements: vi.fn().mockResolvedValue([]) }));
vi.mock("@/app/actions/sante", () => ({ getSyntheseSemaine: vi.fn() }));
vi.mock("@/app/actions/taches", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/actions/taches")>()),
  getTachesAvecRelations: vi.fn().mockResolvedValue([]),
}));

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
});

const TODAY = "2026-10-11"; // dimanche

function monter(taches = [makeTache({ id: "a" })], evenementsAvenir: unknown[] = []) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(queryKeys.taches, taches);
  client.setQueryData(queryKeys.evenementsPlage("2026-10-05", TODAY), []);
  client.setQueryData(queryKeys.evenementsPlage("2026-10-12", "2026-10-18"), evenementsAvenir);
  client.setQueryData(queryKeys.syntheseSemaine(TODAY), {
    kcal: { moyenne: 1920, cibleMoyenne: 2000, nbJours: 6, nbDansLimite: 5 },
    seances: { faites: 2, total: 3 },
    poids: { actuel: 82.4, delta: -0.6, ageJours: 0 },
    taille: null,
    derniereMesure: TODAY,
  });
  render(
    <QueryClientProvider client={client}>
      <RevueView today={TODAY} />
    </QueryClientProvider>
  );
  return client;
}

describe("RevueView", () => {
  it("affiche le bilan, les retards et les 7 prochains jours", () => {
    monter([
      makeTache({ id: "t1", titre: "Fini hier", fait: true, termine_le: "2026-10-10T09:00:00Z" }),
      makeTache({ id: "t2", titre: "Facture en retard", echeance: "2026-10-07" }),
      makeTache({ id: "t3", titre: "Lundi matin", echeance: "2026-10-12" }),
      makeTache({ id: "t4", titre: "Sans date" }),
    ]);
    expect(screen.getByText("1. Les 7 derniers jours")).toBeTruthy();
    expect(screen.getByText("Fini hier")).toBeTruthy();
    expect(screen.getByText("Facture en retard")).toBeTruthy();
    expect(screen.getByText("Lundi matin")).toBeTruthy();
    expect(screen.getAllByText("Libre")).toHaveLength(6);
    expect(screen.getByText(/1 tâche n'a pas d'échéance/)).toBeTruthy();
  });

  it("résume la santé de la semaine avec un lien vers le bilan", () => {
    monter();
    expect(screen.getByText("4. Santé de la semaine")).toBeTruthy();
    expect(screen.getByText("2/3")).toBeTruthy();
    expect(screen.getByText("types faits cette semaine")).toBeTruthy();
    expect(screen.getByText("Pas de relevé")).toBeTruthy(); // tour de taille
    expect(screen.getByRole("link", { name: "Voir le bilan complet" }).getAttribute("href")).toBe("/nutrition/bilan");
  });

  it("regroupe l'assistant IA dans un seul menu, replié au départ", () => {
    monter([makeTache({ id: "t2", titre: "Facture en retard", echeance: "2026-10-07" })]);
    const menu = screen.getByRole("button", { name: /Assistant IA/ });
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    // Plus de boutons IA éparpillés dans les sections.
    expect(screen.queryByRole("button", { name: "Bilan en mots" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Résumé" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Replanifier" })).toBeNull();

    fireEvent.click(menu);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("button", { name: /Analyser ma semaine/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Résumer les 7 derniers jours/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Résumer les 7 prochains jours/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Replanifier les retards/ })).toBeTruthy();
  });

  it("ne propose pas « Replanifier les retards » quand rien n'est en retard", () => {
    monter([makeTache({ id: "t1", echeance: "2026-10-13" })]);
    fireEvent.click(screen.getByRole("button", { name: /Assistant IA/ }));
    expect(screen.getByRole("button", { name: /Analyser ma semaine/ })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Replanifier les retards/ })).toBeNull();
  });

  it("félicite quand rien n'est en retard", () => {
    monter([makeTache({ id: "t1", echeance: "2026-10-13" })]);
    expect(screen.getByText("Rien en retard. Tout est à jour.")).toBeTruthy();
  });

  it("liste les événements à venir, journée entière comprise", () => {
    monter([], [
      { id: "e1", titre: "Dentiste", date: "2026-10-14", heure: "14:00:00", heure_fin: "15:00:00", toute_la_journee: false },
      { id: "e2", titre: "Anniv Léa", date: "2026-10-14", heure: "00:00:00", heure_fin: "23:59:00", toute_la_journee: true },
    ]);
    expect(screen.getByText("Dentiste")).toBeTruthy();
    expect(screen.getByText("Anniv Léa")).toBeTruthy();
    expect(screen.getByText("Journée")).toBeTruthy();
  });

  it("chaque jour à venir renvoie vers l'agenda de ce jour", () => {
    monter([makeTache({ id: "t1", titre: "Lundi matin", echeance: "2026-10-12" })]);
    const lien = screen.getByRole("link", { name: "Ouvrir lundi 12 octobre dans l'agenda" });
    expect(lien.getAttribute("href")).toBe("/agenda?date=2026-10-12&from=revue");
  });

  it("signale un jour chargé par un libellé neutre", () => {
    monter([makeTache({ id: "t1", echeance: "2026-10-12", duree_minutes: 400 })]);
    expect(screen.getByText("Journée chargée")).toBeTruthy();
  });

  it("dit que la revue n'a pas pu se charger au lieu d'afficher des zéros", async () => {
    vi.mocked(getTachesAvecRelations).mockRejectedValueOnce(new Error("réseau"));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(queryKeys.evenementsPlage("2026-10-05", TODAY), []);
    client.setQueryData(queryKeys.evenementsPlage("2026-10-12", "2026-10-18"), []);
    client.setQueryData(queryKeys.syntheseSemaine(TODAY), null);
    render(
      <QueryClientProvider client={client}>
        <RevueView today={TODAY} />
      </QueryClientProvider>
    );
    expect(await screen.findByText("Impossible de charger la revue.")).toBeTruthy();
    expect(screen.queryByText("Rien en retard. Tout est à jour.")).toBeNull();
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
  });

  it("garde la revue chargée quand une relecture échoue, et le dit", async () => {
    const client = monter([makeTache({ id: "t2", titre: "Facture en retard", echeance: "2026-10-07" })]);
    vi.mocked(getTachesAvecRelations).mockRejectedValueOnce(new Error("réseau"));
    await act(() => client.invalidateQueries({ queryKey: queryKeys.taches }));

    expect(await screen.findByText("Actualisation impossible : dernières données affichées.")).toBeTruthy();
    expect(screen.getByText("Facture en retard")).toBeTruthy();

    vi.mocked(getTachesAvecRelations).mockResolvedValueOnce([]);
    fireEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(screen.queryByText(/Actualisation impossible/)).toBeNull());
  });

  it("hors ligne sans données : ni zéros ni « Tout est à jour »", () => {
    onlineManager.setOnline(false);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    render(
      <QueryClientProvider client={client}>
        <RevueView today={TODAY} />
      </QueryClientProvider>
    );
    expect(screen.getByText(/Pas de connexion. La revue se chargera/)).toBeTruthy();
    expect(screen.queryByText("Rien en retard. Tout est à jour.")).toBeNull();
  });

  it("n'annonce pas des jours libres tant que l'agenda n'est pas lu", () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    client.setQueryData(queryKeys.taches, []);
    client.setQueryData(queryKeys.evenementsPlage("2026-10-05", TODAY), []);
    render(
      <QueryClientProvider client={client}>
        <RevueView today={TODAY} />
      </QueryClientProvider>
    );
    expect(screen.queryByText("Libre")).toBeNull();
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
  });

  it("décrit la charge et le contenu du jour à un lecteur d'écran", () => {
    monter([makeTache({ id: "t1", titre: "Lundi matin", echeance: "2026-10-12", duree_minutes: 400 })]);
    const lien = screen.getByRole("link", { name: "Ouvrir lundi 12 octobre dans l'agenda" });
    const description = lien
      .getAttribute("aria-describedby")!
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent)
      .join(" ");
    expect(description).toContain("Journée chargée");
    expect(description).toContain("Lundi matin");
  });
});
