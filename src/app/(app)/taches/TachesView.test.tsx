import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { TachesView } from "./TachesView";
import { queryKeys } from "@/lib/query/keys";
import { makeTache } from "@/test/fixtures";
import { aujourdhuiISO } from "@/lib/date/recurrence";
import { masquerTaches, reafficherTaches } from "@/lib/taches/masquees";

vi.mock("@/app/actions/taches", () => ({
  getTachesAvecRelations: vi.fn(),
  getListes: vi.fn(),
  getTags: vi.fn(),
  createSousTache: vi.fn(),
  deleteSousTache: vi.fn(),
  deleteTache: vi.fn(),
  enregistrerOrdreTaches: vi.fn(),
  reordonnerSousTaches: vi.fn(),
  toggleSousTache: vi.fn(),
  setTacheFait: vi.fn(),
}));
// Hors sujet ici : formulaires d'ajout et geste de tirer-pour-rafraîchir.
vi.mock("../QuickAddFab", () => ({ QuickAddFab: () => null }));
vi.mock("./preloadAddTaskForm", () => ({ preloadAddTaskFormWhenIdle: () => () => {} }));
vi.mock("@/components/PullToRefresh", () => ({ PullToRefresh: ({ children }: { children: ReactNode }) => children }));

import { getListes, getTachesAvecRelations, getTags } from "@/app/actions/taches";

// Vitest tourne sans globals : RTL ne nettoie pas seul entre deux tests.
afterEach(() => {
  cleanup();
});

function monter(donneesEnCache: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  if (donneesEnCache) client.setQueryData(queryKeys.taches, [makeTache({ id: "t1", titre: "Payer le loyer", echeance: aujourdhuiISO() })]);
  render(
    <QueryClientProvider client={client}>
      <TachesView />
    </QueryClientProvider>
  );
  return client;
}

describe("TachesView : actualisation en échec (CLICK-PATH T03)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getListes).mockResolvedValue([]);
    vi.mocked(getTags).mockResolvedValue([]);
    vi.mocked(getTachesAvecRelations).mockRejectedValue(new Error("Failed to fetch"));
  });

  it("garde la liste du cache et prévient discrètement quand le rafraîchissement échoue", async () => {
    monter(true);

    expect(await screen.findByText("Actualisation impossible : dernières données affichées.")).toBeTruthy();
    expect(screen.getByText(/Payer le loyer/)).toBeTruthy();
    expect(screen.queryByText("Impossible de charger les tâches.")).toBeNull();
  });

  it("affiche l'erreur de chargement quand il n'y a aucune donnée à montrer", async () => {
    monter(false);

    expect(await screen.findByText("Impossible de charger les tâches.")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeTruthy();
    expect(screen.queryByText(/Actualisation impossible/)).toBeNull();
  });

  it("n'affiche aucun avertissement quand le chargement réussit", async () => {
    vi.mocked(getTachesAvecRelations).mockResolvedValue([makeTache({ id: "t1", titre: "Payer le loyer", echeance: aujourdhuiISO() })]);
    monter(false);

    expect(await screen.findByText(/Payer le loyer/)).toBeTruthy();
    await waitFor(() => expect(getTachesAvecRelations).toHaveBeenCalled());
    expect(screen.queryByText(/Actualisation impossible/)).toBeNull();
    expect(screen.queryByText("Impossible de charger les tâches.")).toBeNull();
  });
});

describe("TachesView : vue « À faire » et compteur de retard", () => {
  const hier = new Date(Date.now() - 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const demain = new Date(Date.now() + 2 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getListes).mockResolvedValue([]);
    vi.mocked(getTags).mockResolvedValue([]);
    vi.mocked(getTachesAvecRelations).mockResolvedValue([
      makeTache({ id: "a", titre: "Tâche du jour", echeance: aujourdhuiISO() }),
      makeTache({ id: "b", titre: "Tâche en retard", echeance: hier }),
      makeTache({ id: "c", titre: "Tâche future", echeance: demain }),
    ]);
  });

  it("s'ouvre sur « À faire » : le retard et aujourd'hui, pas le futur, le retard d'abord", async () => {
    monter(false);
    expect(await screen.findByText(/Tâche du jour/)).toBeTruthy();
    expect(screen.getByText(/Tâche en retard/)).toBeTruthy();
    expect(screen.queryByText(/Tâche future/)).toBeNull();
    const titres = screen.getAllByRole("button", { name: /\(modifier\)/ }).map((b) => b.textContent);
    expect(titres[0]).toContain("Tâche en retard");
  });

  it("affiche le retard en badge sur le segment, sans l'écrire dans le libellé", async () => {
    monter(false);
    await screen.findByText(/Tâche du jour/);
    const segment = screen.getByRole("button", { name: "En retard, 1" });
    expect(segment.textContent).toBe("En retard1");
  });

  it("n'annonce jamais « Rien à faire » quand du retard existe : la vue le contient", async () => {
    vi.mocked(getTachesAvecRelations).mockResolvedValue([makeTache({ id: "b", titre: "Tâche en retard", echeance: hier })]);
    monter(false);
    expect(await screen.findByText(/Tâche en retard/)).toBeTruthy();
    expect(screen.queryByText("Rien à faire pour l’instant.")).toBeNull();
  });
});

describe("TachesView : cible du bouton « Effacer la recherche »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(getListes).mockResolvedValue([]);
    vi.mocked(getTags).mockResolvedValue([]);
    vi.mocked(getTachesAvecRelations).mockResolvedValue([]);
  });

  it("étend la zone tactile à 44 px sans empiéter sur les voisins (gauche 2 px, droite 10 px)", async () => {
    monter(true);
    const champ = (await screen.findByLabelText("Rechercher une tâche")) as HTMLInputElement;
    fireEvent.change(champ, { target: { value: "loyer" } });
    const bouton = screen.getByRole("button", { name: "Effacer la recherche" });
    // 32 px visuels + 2 + 10 = 44 px de large ; ±8 px en hauteur (barre de 48 px).
    expect(bouton.className).toContain("after:-inset-y-2");
    expect(bouton.className).toContain("after:-left-0.5");
    expect(bouton.className).toContain("after:-right-2.5");
    expect(bouton.className).not.toContain("after:-inset-2");
  });
});

describe("TachesView : recherche, filtres et comptes", () => {
  const hier = new Date(Date.now() - 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const loin = new Date(Date.now() + 40 * 86_400_000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const MAISON = { id: "l1", nom: "Maison", couleur: null, ordre: 0, created_at: "", updated_at: "" };

  beforeEach(() => {
    vi.clearAllMocks();
    // jsdom ne connaît pas scrollIntoView (menu des listes).
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(getListes).mockResolvedValue([MAISON]);
    vi.mocked(getTags).mockResolvedValue([]);
    vi.mocked(getTachesAvecRelations).mockResolvedValue([
      makeTache({ id: "a", titre: "Rendre les livres", echeance: hier }),
      makeTache({ id: "b", titre: "Réserver le train", echeance: loin }),
    ]);
  });
  afterEach(() => reafficherTaches(["a"]));

  it("propose les résultats des autres vues quand la vue courante n'en a pas", async () => {
    monter(false);
    await screen.findByText(/Rendre les livres/);
    fireEvent.change(screen.getByLabelText("Rechercher une tâche"), { target: { value: "train " } });
    expect(screen.getByText(/Aucune tâche ne correspond à « train » dans À faire\./)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Voir 1 résultat dans toutes les tâches" }));
    expect(screen.getByText(/Réserver le train/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Tout" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("sans aucun résultat nulle part, ne renvoie pas vers une autre vue", async () => {
    monter(false);
    await screen.findByText(/Rendre les livres/);
    fireEvent.change(screen.getByLabelText("Rechercher une tâche"), { target: { value: "zzz" } });
    expect(screen.getByText("Aucune tâche ne correspond à « zzz ».")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /dans toutes les tâches/ })).toBeNull();
  });

  it("« Effacer la recherche » rend le focus au champ", async () => {
    monter(false);
    await screen.findByText(/Rendre les livres/);
    const champ = screen.getByLabelText("Rechercher une tâche");
    fireEvent.change(champ, { target: { value: "livres" } });
    fireEvent.click(screen.getByRole("button", { name: "Effacer la recherche" }));
    expect(document.activeElement).toBe(champ);
  });

  it("ne dit pas « Tout est à jour » quand un filtre cache le retard", async () => {
    monter(false);
    await screen.findByText(/Rendre les livres/);
    fireEvent.click(screen.getByRole("button", { name: "En retard, 1" }));
    fireEvent.click(screen.getByRole("button", { name: "Filtres et tri" }));
    fireEvent.click(await screen.findByRole("button", { name: "Haute" }));
    expect(screen.queryByText("Rien en retard. Tout est à jour.")).toBeNull();
    expect(screen.getByText("Rien en retard avec ces filtres.")).toBeTruthy();
  });

  it("une tâche en cours de suppression ne compte plus dans le badge de retard", async () => {
    monter(false);
    await screen.findByRole("button", { name: "En retard, 1" });
    act(() => masquerTaches(["a"]));
    expect(screen.queryByRole("button", { name: "En retard, 1" })).toBeNull();
    expect(screen.getByRole("button", { name: "En retard" })).toBeTruthy();
  });

  it("revient à « Toutes » quand la liste filtrée n'existe plus", async () => {
    vi.mocked(getTachesAvecRelations).mockResolvedValue([
      makeTache({ id: "a", titre: "Rendre les livres", echeance: hier }),
      makeTache({ id: "c", titre: "Peindre", echeance: hier, liste_id: "l1" }),
    ]);
    const client = monter(false);
    await screen.findByText(/Peindre/);
    fireEvent.click(await screen.findByRole("button", { name: "Liste : Toutes" }));
    fireEvent.click(await screen.findByRole("menuitemradio", { name: "Maison" }));
    // AnimatePresence garde la carte le temps de sa sortie : on lit le compte annoncé.
    expect(screen.getByText("1 tâche affichée")).toBeTruthy();
    act(() => void client.setQueryData(queryKeys.listes, [{ ...MAISON, id: "l2", nom: "Travail" }]));
    expect(await screen.findByRole("button", { name: "Liste : Toutes" })).toBeTruthy();
    expect(screen.getByText("2 tâches affichées")).toBeTruthy();
  });
});
