import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ok } from "@/lib/actions/result";
import type { PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";

const actions = vi.hoisted(() => ({
  changerDecisions: vi.fn(),
  forkerPartie: vi.fn(),
  renommerPartie: vi.fn(),
  revenirSemaine: vi.fn(),
  supprimerPartie: vi.fn(),
}));
vi.mock("@/app/actions/officine", () => actions);
vi.mock("@/lib/actions/runAction", () => ({ runAction: async (action: () => Promise<unknown>) => action() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

import { DELAI_ENREGISTREMENT_MS, Reglages, type AvantJeu } from "./Reglages";

const etat = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" }));
const detail = (semaine: number): PartieDetail => ({
  partie: { id: "p1", nom: "Ma partie", typologie: "urbain", semaine, dateDebut: "2027-01-04", dateJeu: "2027-01-04", parentId: null, majLe: "2027-01-05T10:00:00Z" },
  etat: { ...etat, semaine },
  dernierRapport: null,
  historique: [],
});

function afficher(d: PartieDetail, avantJeu?: AvantJeu) {
  const client = new QueryClient();
  return render(
    <QueryClientProvider client={client}>
      <Reglages detail={d} avantJeu={avantJeu} />
    </QueryClientProvider>,
  );
}
const curseurStock = () => screen.getByLabelText("Stock visé");

beforeEach(() => {
  for (const f of Object.values(actions)) f.mockReset();
  actions.changerDecisions.mockResolvedValue(ok(etat.decisions));
  actions.renommerPartie.mockResolvedValue(ok());
  actions.revenirSemaine.mockResolvedValue(ok({ semaine: 6 }));
});
afterEach(cleanup);

describe("Reglages : enregistrement automatique", () => {
  it("enregistre tout seul après une courte pause, avec un retour « Enregistré. »", async () => {
    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "60" } });

    expect(actions.changerDecisions).not.toHaveBeenCalled(); // pas à chaque cran du curseur
    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalledTimes(1), { timeout: DELAI_ENREGISTREMENT_MS + 1500 });
    expect(actions.changerDecisions).toHaveBeenCalledWith("p1", { ...etat.decisions, joursStockCible: 60 });
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Enregistré."));
    expect(screen.queryByRole("button", { name: /Enregistrer/ })).not.toBeInTheDocument();
  });

  it("regroupe plusieurs gestes en un seul enregistrement, avec la dernière valeur", async () => {
    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "40" } });
    fireEvent.change(curseurStock(), { target: { value: "45" } });
    fireEvent.change(curseurStock(), { target: { value: "50" } });

    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalled(), { timeout: DELAI_ENREGISTREMENT_MS + 1500 });
    expect(actions.changerDecisions).toHaveBeenCalledTimes(1);
    expect(actions.changerDecisions).toHaveBeenCalledWith("p1", expect.objectContaining({ joursStockCible: 50 }));
  });

  it("enregistre immédiatement quand l'écran de la partie s'apprête à jouer une semaine", async () => {
    let vider: (() => Promise<void>) | null = null;
    afficher(detail(0), (f) => (vider = f));
    fireEvent.change(curseurStock(), { target: { value: "70" } });

    await vider!();
    expect(actions.changerDecisions).toHaveBeenCalledTimes(1);
    expect(actions.changerDecisions).toHaveBeenCalledWith("p1", expect.objectContaining({ joursStockCible: 70 }));
    // Le minuteur ne rejoue pas le même enregistrement ensuite.
    await new Promise((r) => setTimeout(r, DELAI_ENREGISTREMENT_MS + 200));
    expect(actions.changerDecisions).toHaveBeenCalledTimes(1);
  });

  it("n'enregistre rien quand aucun réglage n'a changé avant de jouer", async () => {
    let vider: (() => Promise<void>) | null = null;
    afficher(detail(0), (f) => (vider = f));
    await vider!();
    expect(actions.changerDecisions).not.toHaveBeenCalled();
  });

  it("n'oublie pas un réglage en attente quand on change d'onglet (démontage)", () => {
    const { unmount } = afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "55" } });
    unmount();
    expect(actions.changerDecisions).toHaveBeenCalledWith("p1", expect.objectContaining({ joursStockCible: 55 }));
  });
});

describe("Reglages : renommer la partie", () => {
  it("renomme avec le nom nettoyé, et le bouton reste inactif tant que le nom est vide ou inchangé", async () => {
    afficher(detail(0));
    const renommer = screen.getByRole("button", { name: "Renommer" });
    expect(renommer).toBeDisabled(); // nom inchangé

    const champ = screen.getByLabelText("Nom de la partie");
    await userEvent.clear(champ);
    expect(renommer).toBeDisabled(); // vide
    await userEvent.type(champ, "  Pharmacie des Lilas  ");
    expect(renommer).toBeEnabled();

    await userEvent.click(renommer);
    expect(actions.renommerPartie).toHaveBeenCalledWith("p1", "Pharmacie des Lilas");
  });
});

describe("Reglages : revenir en arrière", () => {
  it("explique qu'il n'y a rien à annuler en début de partie", () => {
    afficher(detail(0));
    expect(screen.getByText(/rien à annuler/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Revenir en arrière/ })).not.toBeInTheDocument();
  });

  it("demande la semaine cible puis une confirmation qui dit ce qui sera effacé, avant toute action", async () => {
    afficher(detail(10));
    expect(screen.getByLabelText("Revenir à la semaine")).toHaveValue(6); // 4 semaines en arrière par défaut

    await userEvent.click(screen.getByRole("button", { name: /Revenir en arrière/ }));
    const alerte = screen.getByRole("alert");
    expect(alerte).toHaveTextContent("efface définitivement 4 semaines jouées");
    expect(alerte).toHaveTextContent("réglages enregistrés depuis");
    expect(actions.revenirSemaine).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Revenir à la semaine 6" }));
    expect(actions.revenirSemaine).toHaveBeenCalledWith("p1", 6);
  });

  it("permet d'annuler la confirmation sans rien effacer", async () => {
    afficher(detail(10));
    await userEvent.click(screen.getByRole("button", { name: /Revenir en arrière/ }));
    await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(actions.revenirSemaine).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Revenir en arrière/ })).toBeInTheDocument();
  });

  it("refuse une semaine cible hors de la partie", async () => {
    afficher(detail(10));
    const champ = screen.getByLabelText("Revenir à la semaine");
    await userEvent.clear(champ);
    await userEvent.type(champ, "10"); // la partie est déjà à la semaine 10
    expect(screen.getByRole("button", { name: /Revenir en arrière/ })).toBeDisabled();
    expect(screen.getByText(/entre 0 et 9/)).toBeInTheDocument();
  });
});
