import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/actions/result";
import type { PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";
import { queryKeys } from "@/lib/query/keys";

const actions = vi.hoisted(() => ({
  changerDecisions: vi.fn(),
  forkerPartie: vi.fn(),
  renommerPartie: vi.fn(),
  revenirSemaine: vi.fn(),
  supprimerPartie: vi.fn(),
}));
vi.mock("@/app/actions/officine", () => actions);
vi.mock("@/lib/actions/runAction", () => ({ runAction: async (action: () => Promise<unknown>) => action() }));
const routeur = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routeur }));

import { attendreEcritures, DELAI_ENREGISTREMENT_MS, Reglages, type AvantJeu } from "./Reglages";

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

  it("n'oublie pas un réglage en attente quand on change d'onglet (démontage)", async () => {
    const { unmount } = afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "55" } });
    unmount();
    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalledWith("p1", expect.objectContaining({ joursStockCible: 55 })));
  });

  it("enregistre dès que le curseur est relâché, sans attendre la pause", async () => {
    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "62" } });
    fireEvent.pointerUp(curseurStock());
    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalledWith("p1", expect.objectContaining({ joursStockCible: 62 })), { timeout: 100 });
  });

  it("enregistre aussitôt quand la page est masquée (rechargement, fermeture, autre application)", async () => {
    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "63" } });
    window.dispatchEvent(new Event("pagehide"));
    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalledWith("p1", expect.objectContaining({ joursStockCible: 63 })), { timeout: 100 });
  });

  it("au retour sur l'onglet, affiche le réglage parti au démontage, et le geste suivant ne réécrit pas l'ancienne valeur", async () => {
    const client = new QueryClient();
    const cle = queryKeys.officinePartie("p1");
    client.setQueryData(cle, detail(0));
    const monter = () =>
      render(
        <QueryClientProvider client={client}>
          <Reglages detail={client.getQueryData<PartieDetail>(cle)!} />
        </QueryClientProvider>,
      );

    const premier = monter();
    fireEvent.change(curseurStock(), { target: { value: "90" } });
    premier.unmount(); // changement d'onglet moins de 500 ms après le geste

    monter();
    expect(curseurStock()).toHaveValue("90");
    fireEvent.change(screen.getByLabelText("Génériques achetés en direct"), { target: { value: "0.35" } });
    fireEvent.pointerUp(screen.getByLabelText("Génériques achetés en direct"));
    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalledTimes(2));
    expect(actions.changerDecisions).toHaveBeenLastCalledWith("p1", expect.objectContaining({ joursStockCible: 90, partDirectGeneriques: 0.35 }));
  });

  it("écrit les réglages un par un, dans l'ordre des gestes, même d'une montée de l'onglet à l'autre", async () => {
    let terminerPremiere: (r: unknown) => void = () => {};
    actions.changerDecisions.mockReturnValueOnce(new Promise((resolve) => (terminerPremiere = resolve)));
    const premier = afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "70" } });
    premier.unmount();
    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalledTimes(1));

    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "71" } });
    fireEvent.pointerUp(curseurStock());
    await new Promise((r) => setTimeout(r, 50));
    expect(actions.changerDecisions).toHaveBeenCalledTimes(1); // la seconde attend la première

    terminerPremiere(ok(etat.decisions));
    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalledTimes(2));
    expect(actions.changerDecisions).toHaveBeenLastCalledWith("p1", expect.objectContaining({ joursStockCible: 71 }));
  });

  it("se laisse attendre de l'écran de la partie : une écriture partie au démontage finit avant qu'on joue", async () => {
    let terminer: (r: unknown) => void = () => {};
    actions.changerDecisions.mockReturnValueOnce(new Promise((resolve) => (terminer = resolve)));
    const { unmount } = afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "80" } });
    unmount(); // on passe sur le Bord
    let finie = false;
    void attendreEcritures().then(() => (finie = true));
    await new Promise((r) => setTimeout(r, 30));
    expect(finie).toBe(false);
    terminer(ok(etat.decisions));
    await waitFor(() => expect(finie).toBe(true));
  });

  it("n'annonce « Enregistré. » qu'une fois toute la file écrite, et dit l'échec de la dernière écriture", async () => {
    let terminerA: (r: unknown) => void = () => {};
    actions.changerDecisions.mockReturnValueOnce(new Promise((resolve) => (terminerA = resolve)));
    actions.changerDecisions.mockResolvedValueOnce(fail("Impossible d'enregistrer les réglages. Réessaie."));
    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "70" } });
    fireEvent.pointerUp(curseurStock()); // A part
    fireEvent.change(curseurStock(), { target: { value: "72" } });
    fireEvent.pointerUp(curseurStock()); // B attend A

    terminerA(ok(etat.decisions));
    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent(/n'est pas enregistré/));
    expect(screen.getByRole("status")).not.toHaveTextContent("Enregistré.");
  });

  it("un échec au milieu de la file est rattrapé par l'écriture suivante, qui porte les dernières valeurs", async () => {
    let terminerA: (r: unknown) => void = () => {};
    actions.changerDecisions.mockReturnValueOnce(new Promise((resolve) => (terminerA = resolve)));
    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "70" } });
    fireEvent.pointerUp(curseurStock());
    fireEvent.change(curseurStock(), { target: { value: "72" } });
    fireEvent.pointerUp(curseurStock());

    terminerA(fail("Impossible d'enregistrer les réglages. Réessaie."));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Enregistré."));
    expect(actions.changerDecisions).toHaveBeenLastCalledWith("p1", expect.objectContaining({ joursStockCible: 72 }));
  });

  it("rend la main sans attendre la relecture de la partie (jouer ne paie pas une relecture de plus)", async () => {
    const client = new QueryClient();
    vi.spyOn(client, "invalidateQueries").mockReturnValue(new Promise<void>(() => {}));
    let vider: (() => Promise<void>) | null = null;
    render(
      <QueryClientProvider client={client}>
        <Reglages detail={detail(0)} avantJeu={(f) => (vider = f)} />
      </QueryClientProvider>,
    );
    fireEvent.change(curseurStock(), { target: { value: "66" } });
    const fini = await Promise.race([vider!().then(() => true), new Promise((r) => setTimeout(() => r(false), 200))]);
    expect(fini).toBe(true);
    expect(client.invalidateQueries).toHaveBeenCalled();
  });
});

describe("Reglages : supprimer la partie", () => {
  it("quitte la partie sans la relire, pour ne pas afficher « Partie introuvable » avant la liste", async () => {
    actions.supprimerPartie.mockResolvedValue(ok());
    const client = new QueryClient();
    const invalider = vi.spyOn(client, "invalidateQueries");
    render(
      <QueryClientProvider client={client}>
        <Reglages detail={detail(0)} />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Supprimer la partie" }));
    await userEvent.click(screen.getByRole("button", { name: "Supprimer" }));

    await waitFor(() => expect(routeur.push).toHaveBeenCalledWith("/officine"));
    expect(invalider).toHaveBeenCalledWith({ queryKey: queryKeys.officineParties });
    expect(invalider).not.toHaveBeenCalledWith({ queryKey: queryKeys.officine });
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
