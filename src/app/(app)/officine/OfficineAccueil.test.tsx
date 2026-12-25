import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/actions/result";
import { progression, type PartieDeMission } from "@/lib/officine/missions/progression";

const creerPartie = vi.hoisted(() => vi.fn());
const chargerAccueil = vi.hoisted(() => vi.fn());
const demarrerMission = vi.hoisted(() => vi.fn());
const push = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ creerPartie, chargerAccueil, demarrerMission }));
vi.mock("@/lib/actions/runAction", () => ({ runAction: async (action: () => Promise<unknown>) => action() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...reste }: { href: string; children: React.ReactNode }) => <a href={href} {...reste}>{children}</a> }));

import { OfficineAccueil } from "./OfficineAccueil";

/** Réponse de l'accueil : ces parties libres, et les missions à partir des parties de mission enregistrées. */
const accueil = (parties: unknown[], missions: PartieDeMission[] = []) => ok({ parties, missions: progression(missions) });

function afficher() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <OfficineAccueil />
    </QueryClientProvider>,
  );
  return client;
}

async function ouvrirEtRemplir(nom: string) {
  await userEvent.click(await screen.findByRole("button", { name: /Ajouter une partie/ }));
  await userEvent.type(await screen.findByLabelText("Nom de la partie"), nom);
}

beforeEach(() => {
  creerPartie.mockReset();
  push.mockReset();
  chargerAccueil.mockReset();
  chargerAccueil.mockResolvedValue(accueil([]));
});
afterEach(cleanup);

describe("OfficineAccueil : création d'une partie", () => {
  it("referme la feuille (retour arrière de useBackClose) AVANT de naviguer, sinon ce retour annule la navigation", async () => {
    creerPartie.mockResolvedValue(ok({ id: "nouvelle" }));
    const ordre: string[] = [];
    const retour = vi.spyOn(window.history, "back").mockImplementation(() => {
      ordre.push("history.back");
      // Le navigateur déclenche popstate après le retour arrière.
      setTimeout(() => window.dispatchEvent(new PopStateEvent("popstate")), 10);
    });
    push.mockImplementation(() => ordre.push("router.push"));
    afficher();

    await ouvrirEtRemplir("Ma pharmacie");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/officine/nouvelle"));
    expect(ordre).toEqual(["history.back", "router.push"]);
    retour.mockRestore();
  });

  it("navigue quand même si aucun popstate n'arrive (repli)", async () => {
    creerPartie.mockResolvedValue(ok({ id: "repli" }));
    afficher();

    await ouvrirEtRemplir("Sans retour");
    await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/officine/repli"), { timeout: 2000 });
  });

  it("ne crée qu'une partie quand on appuie deux fois, et verrouille le bouton jusqu'à la navigation", async () => {
    let terminer: (r: unknown) => void = () => {};
    creerPartie.mockReturnValue(new Promise((resolve) => (terminer = resolve)));
    afficher();

    await ouvrirEtRemplir("Double tap");
    const bouton = screen.getByRole("button", { name: "Ajouter" });
    await userEvent.click(bouton);
    await userEvent.click(bouton);
    expect(creerPartie).toHaveBeenCalledTimes(1);
    // Pendant la création, le bouton le dit (avant : même aspect que désactivé faute de nom).
    expect(bouton).toHaveTextContent("Ajout…");
    expect(bouton).toHaveAttribute("aria-busy", "true");

    terminer(ok({ id: "unique" }));
    await waitFor(() => expect(push).toHaveBeenCalledTimes(1), { timeout: 2000 });
    expect(creerPartie).toHaveBeenCalledTimes(1);
  });

  it("réactive le bouton quand la création échoue et ne navigue pas", async () => {
    creerPartie.mockResolvedValue(fail("Impossible de créer la partie. Réessaie."));
    afficher();

    await ouvrirEtRemplir("Échec");
    const bouton = screen.getByRole("button", { name: "Ajouter" });
    await userEvent.click(bouton);

    await waitFor(() => expect(bouton).toBeEnabled());
    expect(push).not.toHaveBeenCalled();
  });
});

describe("OfficineAccueil : liste des parties", () => {
  const resume = (semaine: number) => ({
    id: `p${semaine}`,
    nom: `Partie ${semaine}`,
    typologie: "urbain" as const,
    semaine,
    dateDebut: "2027-01-04",
    dateJeu: "2027-01-04",
    parentId: null,
    majLe: "2027-01-05T10:00:00Z",
  });

  it("dit « Pas encore commencée » pour une partie neuve (et non « semaine 0 »)", async () => {
    chargerAccueil.mockResolvedValue(accueil([resume(0), resume(3)]));
    afficher();
    expect(await screen.findByText(/Pas encore commencée/)).toBeInTheDocument();
    expect(screen.queryByText(/semaine 0/)).not.toBeInTheDocument();
    expect(screen.getByText(/Année 1 · semaine 3/)).toBeInTheDocument();
  });

  it("donne aux cartes de partie un retour au toucher et l'anneau de focus du système", async () => {
    chargerAccueil.mockResolvedValue(accueil([resume(2)]));
    afficher();
    const lien = await screen.findByRole("link", { name: /Partie 2/ });
    expect(lien.className).toMatch(/active:/);
    expect(lien.className).toMatch(/focus-visible:ring-kcal/);
  });

  it("traduit une erreur de transport (réponse inattendue) en message français", async () => {
    chargerAccueil.mockRejectedValue(new Error("An unexpected response was received from the server."));
    afficher();
    expect(await screen.findByText(/Impossible de charger les parties/)).toBeInTheDocument();
    expect(screen.queryByText(/unexpected response/)).not.toBeInTheDocument();
  });

  it("montre un compteur de caractères près de la limite du nom", async () => {
    afficher();
    await ouvrirEtRemplir("x".repeat(52));
    expect(screen.getByText("52/60")).toBeInTheDocument();
  });

  it("garde la liste quand une relecture échoue, avec « Réessayer »", async () => {
    chargerAccueil.mockResolvedValue(accueil([resume(2)]));
    const client = afficher();
    await screen.findByText("Partie 2");
    chargerAccueil.mockRejectedValue(new TypeError("Failed to fetch"));
    await client.invalidateQueries();
    expect(await screen.findByText("Actualisation impossible : dernières données affichées.")).toBeInTheDocument();
    expect(screen.getByText("Partie 2")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument();
  });

  it("hors ligne, dit ce qui se passe au lieu de rester sur des blocs gris", async () => {
    onlineManager.setOnline(false);
    try {
      chargerAccueil.mockRejectedValue(new TypeError("Failed to fetch"));
      afficher();
      expect(await screen.findByRole("button", { name: "Réessayer" })).toBeInTheDocument();
    } finally {
      onlineManager.setOnline(true);
    }
  });
});

describe("OfficineAccueil : missions d'abord", () => {
  it("met la mission du moment avant les parties libres, toutes conservées", async () => {
    const libre = { id: "p2", nom: "Partie 2", typologie: "urbain", semaine: 2, dateDebut: "2027-01-04", dateJeu: "2027-01-04", parentId: null, majLe: "2027-01-05T10:00:00Z" };
    chargerAccueil.mockResolvedValue(accueil([libre], [{ id: "m1", semaine: 8, majLe: "2027-01-05", mission: { id: "marge", issue: "reussie" } }]));
    afficher();
    await screen.findByRole("heading", { name: /^Mission 2 : / });
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Mission 2 : Des clients repartent les mains vides",
      "Les missions",
      "Partie libre",
    ]);
    expect(screen.getByRole("link", { name: /Partie 2/ })).toHaveAttribute("href", "/officine/p2");
  });
});
