import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/actions/result";
import type { PartieDetail } from "@/lib/officine/dto";
import { HORIZON_EFFET_SEMAINES } from "@/lib/officine/effets";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { engagementTenu } from "@/lib/officine/moteur/fournisseurs";
import { eurosEntiers } from "@/lib/officine/format";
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
const curseurStock = () => screen.getByRole("slider", { name: "Stock visé" });
const statutStock = () => within(screen.getByRole("group", { name: "Stock visé" })).getByRole("status");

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
    await waitFor(() => expect(within(screen.getByRole("group", { name: "Stock visé" })).getByRole("status")).toHaveTextContent("Enregistré"));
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
    fireEvent.change(screen.getByRole("slider", { name: "Génériques achetés en direct" }), { target: { value: "0.35" } });
    fireEvent.pointerUp(screen.getByRole("slider", { name: "Génériques achetés en direct" }));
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
    await waitFor(() => expect(statutStock()).toHaveTextContent("Non enregistré"));
    expect(statutStock()).not.toHaveTextContent("Enregistré.");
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
    await waitFor(() => expect(statutStock()).toHaveTextContent("Enregistré."));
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

const groupe = (nom: string) => screen.getByRole("group", { name: nom });

describe("Reglages : statut d'enregistrement visible près du curseur touché", () => {
  it("affiche « Enregistré » à côté du curseur réglé, même le premier (le statut n'est plus sous le troisième)", async () => {
    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "60" } });
    fireEvent.pointerUp(curseurStock());
    await waitFor(() => expect(within(groupe("Stock visé")).getByRole("status")).toHaveTextContent("Enregistré"));
    expect(within(groupe("Prix de la vente libre")).getByRole("status")).toHaveTextContent("");
  });

  it("en cas d'échec, garde « Non enregistré » et propose de réessayer", async () => {
    actions.changerDecisions.mockResolvedValueOnce(fail("Impossible d'enregistrer les réglages. Réessaie."));
    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "61" } });
    fireEvent.pointerUp(curseurStock());
    const stock = groupe("Stock visé");
    await waitFor(() => expect(within(stock).getByRole("status")).toHaveTextContent("Non enregistré"));
    await new Promise((r) => setTimeout(r, DELAI_ENREGISTREMENT_MS + 100));
    expect(within(stock).getByRole("status")).toHaveTextContent("Non enregistré"); // persistant

    await userEvent.click(within(stock).getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(within(stock).getByRole("status")).toHaveTextContent("Enregistré"));
    expect(actions.changerDecisions).toHaveBeenCalledTimes(2);
    expect(actions.changerDecisions).toHaveBeenLastCalledWith("p1", expect.objectContaining({ joursStockCible: 61 }));
  });
});

describe("Reglages : repères et effet chiffré", () => {
  it("montre les bornes, la moyenne CGP et la valeur de départ sous la piste du stock", () => {
    afficher(detail(0));
    const stock = groupe("Stock visé");
    expect(within(stock).getByText("15 j")).toBeInTheDocument();
    expect(within(stock).getByText("90 j")).toBeInTheDocument();
    expect(within(stock).getByText(/CGP 44 j/)).toBeInTheDocument();
    expect(within(stock).getByText(`départ ${etat.decisions.joursStockCible} j`)).toBeInTheDocument();
    expect(within(groupe("Prix de la vente libre")).getByText("référence")).toBeInTheDocument();
  });

  it("l'aide du stock parle en jours d'achats, l'unité du curseur, sans la mélanger aux jours de chiffre d'affaires", () => {
    afficher(detail(0));
    const aide = within(groupe("Stock visé")).getByText(/trésorerie immobilisée/);
    expect(aide).toHaveTextContent("jours d'achats");
    expect(aide).toHaveTextContent("44 jours");
    expect(aide).not.toHaveTextContent("36 jours de CA");
  });

  it("chiffre l'effet du stock visé avec le moteur, par rapport à la moyenne CGP", async () => {
    // Attendu calculé à part, en jouant deux fois le moteur (pas avec la fonction testée).
    const stockApres = (jours: number) =>
      simulerSemaines({ ...etat, decisions: { ...etat.decisions, joursStockCible: jours } }, HORIZON_EFFET_SEMAINES).etat.stockCout;
    const enEuros = (c: number) => eurosEntiers(Math.round(c / 10000) * 10000).replace(/\s/g, " "); // jest-dom normalise les espaces insécables
    afficher(detail(0));
    const effet = () => within(groupe("Stock visé")).getByText(/moyenne CGP :|Au niveau/);

    fireEvent.change(curseurStock(), { target: { value: "60" } });
    fireEvent.pointerUp(curseurStock());
    expect(effet()).toHaveTextContent(`≈ ${enEuros(stockApres(60) - stockApres(44))} de stock en plus`);

    // Un autre réglage change vraiment le résultat : sous la moyenne, moins de stock et des ventes perdues (rupture).
    fireEvent.change(curseurStock(), { target: { value: "20" } });
    fireEvent.pointerUp(curseurStock());
    expect(effet()).toHaveTextContent(`≈ ${enEuros(stockApres(44) - stockApres(20))} de stock en moins`);
    expect(effet()).toHaveTextContent(/de ventes en moins/);
  });

  it("chiffre l'effet du prix sur la marge, par rapport au prix de référence", async () => {
    afficher(detail(0));
    fireEvent.change(screen.getByRole("slider", { name: "Prix de la vente libre" }), { target: { value: "1.1" } });
    fireEvent.pointerUp(screen.getByRole("slider", { name: "Prix de la vente libre" }));
    await waitFor(() => expect(within(groupe("Prix de la vente libre")).getByText(/de marge en plus/)).toBeInTheDocument());
  });

  it("ne recalcule l'effet qu'au relâchement, et seulement pour le curseur touché", () => {
    afficher(detail(0));
    const effetPrix = () => within(groupe("Prix de la vente libre")).getByText(/^Au prix de référence|par rapport au prix de référence :/);
    const avantPrix = effetPrix().textContent;
    const stock = within(groupe("Stock visé"));
    const avantStock = stock.getByText(/moyenne CGP :|Au niveau/).textContent;

    fireEvent.change(curseurStock(), { target: { value: "80" } });
    expect(stock.getByText(/moyenne CGP :|Au niveau/).textContent).toBe(avantStock); // pas à chaque cran du glissement
    fireEvent.pointerUp(curseurStock());
    expect(stock.getByText(/moyenne CGP :|Au niveau/).textContent).not.toBe(avantStock);
    expect(effetPrix().textContent).toBe(avantPrix);
  });
});

describe("Reglages : engagements pris chez les laboratoires", () => {
  const avecEngagement = (): PartieDetail => {
    const d = detail(0);
    return { ...d, etat: { ...d.etat, fournisseurs: { ...d.etat.fournisseurs, generika: { ...d.etat.fournisseurs.generika, engagement: 0.5 } } } };
  };

  it("marque l'engagement sur la piste et avertit, chiffres à l'appui, quand on descend nettement dessous", async () => {
    const ouvrirLabos = vi.fn();
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <Reglages detail={avecEngagement()} onOuvrirLabos={ouvrirLabos} />
      </QueryClientProvider>,
    );
    const direct = groupe("Génériques achetés en direct");
    expect(within(direct).getByText("engagé : 50 %")).toBeInTheDocument();
    expect(within(direct).queryByRole("alert")).not.toBeInTheDocument();

    const curseur = screen.getByRole("slider", { name: "Génériques achetés en direct" });
    fireEvent.change(curseur, { target: { value: "0.3" } });
    expect(within(direct).queryByRole("alert")).not.toBeInTheDocument(); // pas d'annonce à chaque cran du glissement
    fireEvent.pointerUp(curseur);
    const alerte = within(direct).getByRole("alert");
    expect(alerte).toHaveTextContent("Générika Santé");
    expect(alerte).toHaveTextContent("50 %");
    expect(alerte).toHaveTextContent("20 points");
    await userEvent.click(within(direct).getByRole("button", { name: /Labos/ }));
    expect(ouvrirLabos).toHaveBeenCalled();
  });

  it.each([
    [0.4, 0.3],
    [0.55, 0.45],
    [0.8, 0.7],
  ])("à exactement 10 points sous l'engagement (%s promis, %s acheté), suit le bilan annuel du moteur", (promis, achete) => {
    const d = detail(0);
    const avec = { ...d, etat: { ...d.etat, fournisseurs: { ...d.etat.fournisseurs, generika: { ...d.etat.fournisseurs.generika, engagement: promis } } } };
    afficher(avec);
    const curseur = screen.getByRole("slider", { name: "Génériques achetés en direct" });
    fireEvent.change(curseur, { target: { value: String(achete) } });
    fireEvent.pointerUp(curseur);
    const alerte = within(groupe("Génériques achetés en direct")).queryByRole("alert");
    if (engagementTenu(Number(String(achete)), promis)) expect(alerte).not.toBeInTheDocument();
    else expect(alerte).toBeInTheDocument();
  });
});

describe("Reglages : pendant le calcul d'une semaine", () => {
  it("désactive aussi la gestion de la partie (copier, supprimer, renommer, revenir en arrière)", async () => {
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <Reglages detail={detail(10)} enCours />
      </QueryClientProvider>,
    );
    await userEvent.type(screen.getByLabelText("Nom de la partie"), " bis");
    // aria-disabled : les boutons restent focalisables (le focus ne saute pas), mais ne font rien.
    for (const nom of ["Renommer", /Créer une copie/, "Supprimer la partie", /Revenir en arrière/]) {
      expect(screen.getByRole("button", { name: nom })).toHaveAttribute("aria-disabled", "true");
    }
    await userEvent.click(screen.getByRole("button", { name: /Créer une copie/ }));
    await userEvent.click(screen.getByRole("button", { name: "Supprimer la partie" }));
    await userEvent.click(screen.getByRole("button", { name: /Revenir en arrière/ }));
    expect(actions.forkerPartie).not.toHaveBeenCalled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("Reglages : supprimer la partie", () => {
  it("distingue le déclencheur de suppression de « Créer une copie » : texte neutre qui passe au rouge au survol ou au focus", () => {
    afficher(detail(0));
    const supprimer = screen.getByRole("button", { name: "Supprimer la partie" });
    const copier = screen.getByRole("button", { name: /Créer une copie/ });
    expect(supprimer.className).not.toBe(copier.className);
    expect(supprimer.className).toMatch(/text-ink-2/);
    expect(supprimer.className).toMatch(/hover:text-alert/);
    expect(supprimer.className).toMatch(/focus-visible:text-alert/);
  });

  it("place le focus sur « Annuler » à l'ouverture de la confirmation, puis le rend au bouton d'origine", async () => {
    afficher(detail(0));
    await userEvent.click(screen.getByRole("button", { name: "Supprimer la partie" }));
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();
    expect(screen.getByRole("button", { name: "Supprimer" }).className).toContain("bg-alert"); // action irréversible en rouge plein
    await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(screen.getByRole("button", { name: "Supprimer la partie" })).toHaveFocus();
  });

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
    expect(renommer).toHaveAttribute("aria-disabled", "true"); // nom inchangé

    const champ = screen.getByLabelText("Nom de la partie");
    await userEvent.clear(champ);
    expect(renommer).toHaveAttribute("aria-disabled", "true"); // vide
    await userEvent.type(champ, "  Pharmacie des Lilas  ");
    expect(renommer).toHaveAttribute("aria-disabled", "false");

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
    // 4 semaines en arrière par défaut, nommée comme dans l'en-tête de la partie.
    expect(screen.getByLabelText("Revenir à")).toHaveDisplayValue("Année 1 · semaine 6");

    await userEvent.click(screen.getByRole("button", { name: /Revenir en arrière/ }));
    const alerte = screen.getByRole("alert");
    expect(alerte).toHaveTextContent("efface définitivement 4 semaines jouées");
    expect(alerte).toHaveTextContent("réglages enregistrés depuis");
    expect(actions.revenirSemaine).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Annuler" })).toHaveFocus();

    await userEvent.click(screen.getByRole("button", { name: "Revenir à Année 1 · semaine 6" }));
    expect(actions.revenirSemaine).toHaveBeenCalledWith("p1", 6);
  });

  it("propose les semaines au format de l'en-tête, même au-delà d'un an", async () => {
    afficher(detail(60));
    const champ = screen.getByLabelText("Revenir à");
    expect(champ).toHaveDisplayValue("Année 2 · semaine 4");
    expect(within(champ).queryByRole("option", { name: "Année 2 · semaine 8" })).not.toBeInTheDocument(); // semaine en cours : rien à annuler
    await userEvent.selectOptions(champ, "Année 1 · semaine 50");
    await userEvent.click(screen.getByRole("button", { name: /Revenir en arrière/ }));
    expect(screen.getByRole("alert")).toHaveTextContent("efface définitivement 10 semaines jouées");
    await userEvent.click(screen.getByRole("button", { name: "Revenir à Année 1 · semaine 50" }));
    expect(actions.revenirSemaine).toHaveBeenCalledWith("p1", 50);
  });

  it("permet d'annuler la confirmation sans rien effacer, et rend le focus au bouton", async () => {
    afficher(detail(10));
    await userEvent.click(screen.getByRole("button", { name: /Revenir en arrière/ }));
    await userEvent.click(screen.getByRole("button", { name: "Annuler" }));
    expect(actions.revenirSemaine).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /Revenir en arrière/ })).toHaveFocus();
  });

  it("« Annuler » ne fait rien pendant que le retour arrière s'exécute", async () => {
    let terminer: (r: unknown) => void = () => {};
    actions.revenirSemaine.mockReturnValueOnce(new Promise((resolve) => (terminer = resolve)));
    afficher(detail(10));
    await userEvent.click(screen.getByRole("button", { name: /Revenir en arrière/ }));
    await userEvent.click(screen.getByRole("button", { name: "Revenir à Année 1 · semaine 6" }));
    await waitFor(() => expect(actions.revenirSemaine).toHaveBeenCalled());
    const annuler = screen.getByRole("button", { name: "Annuler" });
    expect(annuler).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(annuler);
    expect(screen.getByRole("alert")).toHaveTextContent("efface définitivement"); // la confirmation reste ouverte
    terminer(ok({ semaine: 6 }));
  });

  it("après le retour (onglet remonté sur la semaine rétablie), le focus va sur la phrase qui le confirme", async () => {
    const client = new QueryClient();
    const vue = render(
      <QueryClientProvider client={client}>
        <Reglages key="p1-10" detail={detail(10)} />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: /Revenir en arrière/ }));
    await userEvent.click(screen.getByRole("button", { name: "Revenir à Année 1 · semaine 6" }));
    await waitFor(() => expect(actions.revenirSemaine).toHaveBeenCalled());
    vue.rerender(
      <QueryClientProvider client={client}>
        <Reglages key="p1-6" detail={detail(6)} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByText("Partie ramenée à « Année 1 · semaine 6 ».")).toHaveFocus());
  });
});

describe("Reglages : un défilement ne dérègle pas un curseur", () => {
  it("rétablit la valeur quand le geste parti du curseur devient un défilement, sans rien enregistrer", async () => {
    afficher(detail(0));
    const avant = (curseurStock() as HTMLInputElement).value;
    fireEvent.pointerDown(curseurStock());
    fireEvent.change(curseurStock(), { target: { value: "75" } });
    fireEvent.pointerCancel(curseurStock());

    expect(curseurStock()).toHaveValue(avant);
    await new Promise((r) => setTimeout(r, DELAI_ENREGISTREMENT_MS + 100));
    expect(actions.changerDecisions).not.toHaveBeenCalled();
  });

  it("garde le réglage précédent encore en attente, et lui seul", async () => {
    afficher(detail(0));
    fireEvent.change(curseurStock(), { target: { value: "60" } });
    fireEvent.pointerDown(curseurStock());
    fireEvent.change(curseurStock(), { target: { value: "75" } });
    fireEvent.pointerCancel(curseurStock());

    await waitFor(() => expect(actions.changerDecisions).toHaveBeenCalledTimes(1), { timeout: DELAI_ENREGISTREMENT_MS + 1500 });
    expect(actions.changerDecisions).toHaveBeenCalledWith("p1", { ...etat.decisions, joursStockCible: 60 });
  });
});
