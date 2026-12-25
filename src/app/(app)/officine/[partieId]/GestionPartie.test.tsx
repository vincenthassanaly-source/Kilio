import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/actions/result";
import type { PartieResume } from "@/lib/officine/dto";
import { queryKeys } from "@/lib/query/keys";

const actions = vi.hoisted(() => ({ forkerPartie: vi.fn(), renommerPartie: vi.fn(), supprimerPartie: vi.fn() }));
vi.mock("@/app/actions/officine", () => actions);
vi.mock("@/lib/actions/runAction", () => ({ runAction: async (action: () => Promise<unknown>) => action() }));
const routeur = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routeur }));

import { GestionPartie } from "./GestionPartie";

const partie = (semaine: number): PartieResume => ({
  id: "p1",
  nom: "Ma partie",
  typologie: "urbain",
  semaine,
  dateDebut: "2027-01-04",
  dateJeu: "2027-01-04",
  parentId: null,
  majLe: "2027-01-05T10:00:00Z",
});

const onRevenir = vi.fn<(cible: number) => Promise<boolean>>();
const onRevenue = vi.fn();
function afficher(semaine: number, enCours = false, client = new QueryClient()) {
  return render(
    <QueryClientProvider client={client}>
      <GestionPartie partie={partie(semaine)} enCours={enCours} onRevenir={onRevenir} onRevenue={onRevenue} />
    </QueryClientProvider>,
  );
}
const menu = () => screen.getByRole("button", { name: "Gérer la partie" });
async function ouvrir(choix: RegExp) {
  await userEvent.click(menu());
  await userEvent.click(screen.getByRole("menuitem", { name: choix }));
  return screen.findByRole("dialog");
}

beforeEach(() => {
  for (const f of Object.values(actions)) f.mockReset();
  routeur.push.mockReset();
  onRevenue.mockReset();
  onRevenir.mockReset();
  onRevenir.mockResolvedValue(true);
  actions.renommerPartie.mockResolvedValue(ok());
});
afterEach(cleanup);

describe("GestionPartie : menu « … »", () => {
  it("range les quatre actions dans le menu, chacune dans sa feuille, et rend le focus au menu à la fermeture", async () => {
    afficher(10);
    await userEvent.click(menu());
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Renommer", "Revenir en arrière…", "Créer une copie", "Supprimer la partie…"]);
    await userEvent.click(screen.getByRole("menuitem", { name: "Créer une copie" }));
    const feuille = await screen.findByRole("dialog", { name: "Copier la partie" });
    expect(actions.forkerPartie).not.toHaveBeenCalled(); // ouvrir n'agit pas
    await userEvent.click(within(feuille).getByRole("button", { name: "Fermer" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(menu()).toHaveFocus();
  });

  it("le retour système ferme la feuille", async () => {
    afficher(10);
    await ouvrir(/^Renommer/);
    window.history.back();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("pendant le calcul d'une semaine, rien ne part (copier, supprimer, renommer, revenir en arrière)", async () => {
    afficher(10, true);
    // aria-disabled : les boutons restent focalisables (le focus ne saute pas), mais ne font rien.
    const essais: [RegExp, string | RegExp][] = [
      [/^Renommer/, "Renommer"],
      [/^Créer une copie/, "Créer la copie"],
      [/^Supprimer/, "Supprimer"],
      [/^Revenir/, /^Revenir à/],
    ];
    for (const [choix, bouton] of essais) {
      const feuille = await ouvrir(choix);
      if (bouton === "Renommer") await userEvent.type(within(feuille).getByLabelText("Nom de la partie"), " bis");
      const b = within(feuille).getByRole("button", { name: bouton });
      expect(b).toHaveAttribute("aria-disabled", "true");
      await userEvent.click(b);
      await userEvent.click(within(feuille).getByRole("button", { name: "Fermer" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    }
    for (const f of Object.values(actions)) expect(f).not.toHaveBeenCalled();
    expect(onRevenir).not.toHaveBeenCalled();
  });
});

describe("GestionPartie : copier", () => {
  it("ouvre la copie une fois la feuille refermée, sans qu'un second tap en crée une autre", async () => {
    actions.forkerPartie.mockResolvedValue(ok({ id: "p2" }));
    afficher(10);
    const feuille = await ouvrir(/^Créer une copie/);
    await userEvent.dblClick(within(feuille).getByRole("button", { name: "Créer la copie" }));
    await waitFor(() => expect(routeur.push).toHaveBeenCalledWith("/officine/p2"));
    expect(actions.forkerPartie).toHaveBeenCalledTimes(1);
    expect(actions.forkerPartie).toHaveBeenCalledWith("p1", { nom: "Ma partie (copie)" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("GestionPartie : supprimer la partie", () => {
  it("distingue la suppression : confirmation à part, action irréversible en rouge plein, focus rendu au menu après « Annuler »", async () => {
    afficher(0);
    const feuille = await ouvrir(/^Supprimer/);
    expect(feuille).toHaveTextContent("Supprimer définitivement cette partie et tout son historique ?");
    expect(within(feuille).getByRole("button", { name: "Supprimer" }).className).toContain("bg-alert");
    expect(within(feuille).getByRole("button", { name: "Supprimer" })).not.toHaveFocus();
    await userEvent.click(within(feuille).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(actions.supprimerPartie).not.toHaveBeenCalled();
    expect(menu()).toHaveFocus();
  });

  it("quitte la partie sans la relire, pour ne pas afficher « Partie introuvable » avant la liste", async () => {
    actions.supprimerPartie.mockResolvedValue(ok());
    const client = new QueryClient();
    const invalider = vi.spyOn(client, "invalidateQueries");
    afficher(0, false, client);
    await userEvent.click(within(await ouvrir(/^Supprimer/)).getByRole("button", { name: "Supprimer" }));

    await waitFor(() => expect(routeur.push).toHaveBeenCalledWith("/officine"));
    expect(invalider).toHaveBeenCalledWith({ queryKey: queryKeys.officineAccueil });
    expect(invalider).not.toHaveBeenCalledWith({ queryKey: queryKeys.officine });
  });

  it("garde la feuille ouverte quand la suppression échoue", async () => {
    actions.supprimerPartie.mockResolvedValue(fail("Impossible de supprimer la partie. Réessaie."));
    afficher(0);
    const feuille = await ouvrir(/^Supprimer/);
    await userEvent.click(within(feuille).getByRole("button", { name: "Supprimer" }));
    await waitFor(() => expect(within(feuille).getByRole("button", { name: "Supprimer" })).toHaveAttribute("aria-disabled", "false"));
    expect(routeur.push).not.toHaveBeenCalled();
  });
});

describe("GestionPartie : renommer", () => {
  it("renomme avec le nom nettoyé, et le bouton reste inactif tant que le nom est vide ou inchangé", async () => {
    afficher(0);
    const feuille = await ouvrir(/^Renommer/);
    const renommer = within(feuille).getByRole("button", { name: "Renommer" });
    expect(renommer).toHaveAttribute("aria-disabled", "true"); // nom inchangé

    const champ = within(feuille).getByLabelText("Nom de la partie");
    await userEvent.clear(champ);
    expect(renommer).toHaveAttribute("aria-disabled", "true"); // vide
    await userEvent.type(champ, "  Pharmacie des Lilas  ");
    expect(renommer).toHaveAttribute("aria-disabled", "false");

    await userEvent.click(renommer);
    expect(actions.renommerPartie).toHaveBeenCalledWith("p1", "Pharmacie des Lilas");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("GestionPartie : revenir en arrière", () => {
  it("ne propose rien à annuler en début de partie", async () => {
    afficher(0);
    await userEvent.click(menu());
    expect(screen.getByRole("menuitem", { name: /^Revenir en arrière/ })).toBeDisabled();
  });

  it("demande la semaine cible et dit ce qui sera effacé, avant toute action", async () => {
    afficher(10);
    const feuille = await ouvrir(/^Revenir/);
    // 4 semaines en arrière par défaut, nommée comme dans l'en-tête de la partie.
    expect(within(feuille).getByLabelText("Revenir à")).toHaveDisplayValue("Année 1 · semaine 6");
    expect(feuille).toHaveTextContent("efface définitivement 4 semaines jouées");
    expect(feuille).toHaveTextContent("réglages enregistrés depuis");
    expect(onRevenir).not.toHaveBeenCalled();

    await userEvent.click(within(feuille).getByRole("button", { name: "Revenir à Année 1 · semaine 6" }));
    expect(onRevenir).toHaveBeenCalledWith(6);
    // L'écran ne change d'onglet qu'une fois la feuille refermée.
    await waitFor(() => expect(onRevenue).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("propose les semaines au format de l'en-tête, même au-delà d'un an", async () => {
    afficher(60);
    const feuille = await ouvrir(/^Revenir/);
    const champ = within(feuille).getByLabelText("Revenir à");
    expect(champ).toHaveDisplayValue("Année 2 · semaine 4");
    expect(within(champ).queryByRole("option", { name: "Année 2 · semaine 8" })).not.toBeInTheDocument(); // semaine en cours : rien à annuler
    await userEvent.selectOptions(champ, "Année 1 · semaine 50");
    expect(feuille).toHaveTextContent("efface définitivement 10 semaines jouées");
    await userEvent.click(within(feuille).getByRole("button", { name: "Revenir à Année 1 · semaine 50" }));
    expect(onRevenir).toHaveBeenCalledWith(50);
  });

  it("« Annuler » referme sans rien effacer", async () => {
    afficher(10);
    const feuille = await ouvrir(/^Revenir/);
    await userEvent.click(within(feuille).getByRole("button", { name: "Annuler" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(onRevenir).not.toHaveBeenCalled();
    expect(menu()).toHaveFocus();
  });

  it("« Annuler » ne fait rien pendant que le retour arrière s'exécute, et un échec garde la feuille ouverte", async () => {
    let terminer: (fait: boolean) => void = () => {};
    onRevenir.mockReturnValueOnce(new Promise((resolve) => (terminer = resolve)));
    afficher(10);
    const feuille = await ouvrir(/^Revenir/);
    await userEvent.click(within(feuille).getByRole("button", { name: "Revenir à Année 1 · semaine 6" }));
    const annuler = within(feuille).getByRole("button", { name: "Annuler" });
    expect(annuler).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(annuler);
    expect(screen.getByRole("dialog")).toHaveTextContent("efface définitivement");
    terminer(false);
    await waitFor(() => expect(annuler).toHaveAttribute("aria-disabled", "false"));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(onRevenue).not.toHaveBeenCalled();
  });
});
