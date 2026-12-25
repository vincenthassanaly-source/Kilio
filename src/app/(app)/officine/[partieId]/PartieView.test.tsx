import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/lib/actions/result";
import type { PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";
import { trouverMission } from "@/lib/officine/missions/definitions";
import { preparerMission } from "@/lib/officine/missions/scenario";

const avancerPartie = vi.hoisted(() => vi.fn());
const chargerPartie = vi.hoisted(() => vi.fn());
const revenirSemaine = vi.hoisted(() => vi.fn());
const demarrerMission = vi.hoisted(() => vi.fn());
const routeur = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("@/app/actions/officine", () => ({ avancerPartie, chargerPartie, demarrerMission, revenirSemaine, forkerPartie: vi.fn(), renommerPartie: vi.fn(), supprimerPartie: vi.fn(), lireComptabilite: vi.fn() }));
vi.mock("@/lib/actions/runAction", () => ({
  MESSAGE_HORS_LIGNE: "hors ligne",
  runAction: async (action: () => Promise<unknown>) => action(),
}));
const showErrorToast = vi.hoisted(() => vi.fn());
vi.mock("@/components/toast/toast-store", async (original) => ({ ...(await original<object>()), showErrorToast }));
// Les onglets ont leurs propres tests : ici on ne vérifie que le cadre de la partie.
vi.mock("./MaSemaine", () => ({
  MaSemaine: ({
    periodeJouee,
    onDecider,
    onExpliquer,
    onAnnulerPeriode,
    objectif,
  }: {
    objectif?: React.ReactNode;
    periodeJouee?: { depuis: number };
    onDecider: (vers: string) => void;
    onExpliquer: (cible: { cle: string }) => void;
    onAnnulerPeriode?: (semaine: number) => void;
  }) => (
    <>
      {objectif}
      {periodeJouee ? (
        <button type="button" onClick={() => onAnnulerPeriode?.(periodeJouee.depuis)}>
          Annuler la série
        </button>
      ) : null}
      <p>Contenu de la semaine{periodeJouee ? ` depuis la semaine ${periodeJouee.depuis}` : ""}</p>
      <button type="button" onClick={() => onDecider("labos")}>
        Négocier avec un labo
      </button>
      <button type="button" onClick={() => onExpliquer({ cle: "tresorerie" })}>
        Toucher la trésorerie
      </button>
    </>
  ),
}));
vi.mock("next/navigation", () => ({ useRouter: () => routeur, usePathname: () => "/officine/p1" }));
// Les Livres gardent un état local (recherche, notions ouvertes) : on compte leurs montées.
const montagesLivres = vi.hoisted(() => ({ n: 0 }));
const viderReglages = vi.hoisted(() => vi.fn(async () => {}));
// File d'écritures des réglages, qui survit au démontage de l'onglet : on la tient ouverte ou fermée à la main.
const fileReglages = vi.hoisted(() => ({ promesse: Promise.resolve() as Promise<unknown> }));
vi.mock("./Reglages", async () => {
  const { useEffect } = await import("react");
  return {
    attendreEcritures: () => fileReglages.promesse,
    Reglages: ({ avantJeu }: { avantJeu?: (vider: (() => Promise<void>) | null) => void }) => {
      useEffect(() => {
        avantJeu?.(viderReglages);
        return () => avantJeu?.(null);
      }, [avantJeu]);
      return <p>Contenu des réglages</p>;
    },
  };
});
vi.mock("./Fournisseurs", () => ({ Fournisseurs: () => <p>Contenu des laboratoires</p> }));
vi.mock("./Comptabilite", async () => {
  const { useEffect } = await import("react");
  return {
    Comptabilite: ({ vue }: { vue: string }) => {
      useEffect(() => void montagesLivres.n++, []);
      return <p>Comptes : {vue}</p>;
    },
  };
});
vi.mock("./Glossaire", () => ({ Glossaire: () => <p>Contenu du glossaire</p> }));

import { PartieView } from "./PartieView";

const etat = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" }));
const detail: PartieDetail = {
  partie: { id: "p1", nom: "Ma partie", typologie: "urbain", semaine: 0, dateDebut: "2027-01-04", dateJeu: "2027-01-04", parentId: null, majLe: "2027-01-05T10:00:00Z" },
  etat,
  dernierRapport: null,
  historique: [],
};

/** `retry` : nombre de nouvelles tentatives par défaut du client (1 dans l'app, `providers.tsx`). */
function afficher(retry: number | false = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry } } });
  render(
    <QueryClientProvider client={client}>
      <PartieView partieId="p1" />
    </QueryClientProvider>,
  );
  return client;
}

/** Ouvre la file d'écritures des réglages ; renvoie de quoi la terminer. */
function fileOuverte() {
  let terminer: () => void = () => {};
  fileReglages.promesse = new Promise<void>((resolve) => (terminer = resolve));
  return terminer;
}

beforeEach(() => {
  fileReglages.promesse = Promise.resolve();
  avancerPartie.mockReset();
  chargerPartie.mockReset();
  chargerPartie.mockResolvedValue(ok(detail));
  Element.prototype.scrollIntoView = vi.fn();
  // L'onglet vit dans l'adresse : chaque test repart de « Ma semaine ».
  window.history.replaceState(null, "", "/");
});
afterEach(cleanup);

describe("PartieView : retour d'information quand on joue des semaines", () => {
  it("annonce le calcul, garde le focus sur le bouton touché, ignore un second tap, puis annonce le résultat", async () => {
    let terminer: (r: unknown) => void = () => {};
    avancerPartie.mockReturnValue(new Promise((resolve) => (terminer = resolve)));
    afficher();

    const bouton = await screen.findByRole("button", { name: "+13 semaines" });
    await userEvent.click(bouton);

    // Pendant le calcul : message visible et annoncé, contenu déclaré occupé, bouton inactif MAIS toujours focalisé.
    expect(await screen.findByRole("status")).toHaveTextContent("Calcul de 13 semaines…");
    expect(bouton).toHaveAttribute("aria-disabled", "true");
    expect(bouton).toHaveFocus();
    expect(screen.getByText("Contenu de la semaine").parentElement).toHaveAttribute("aria-busy", "true");

    await userEvent.click(bouton);
    expect(avancerPartie).toHaveBeenCalledTimes(1);

    terminer(ok({ semaine: 13 }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("13 semaines jouées."));
    expect(bouton).toHaveAttribute("aria-disabled", "false");
  });

  it("enregistre le réglage en attente AVANT de jouer, pour que la semaine parte avec les valeurs affichées", async () => {
    const ordre: string[] = [];
    viderReglages.mockReset();
    viderReglages.mockImplementation(async () => void ordre.push("réglages enregistrés"));
    avancerPartie.mockImplementation(async () => {
      ordre.push("semaine jouée");
      return ok({ semaine: 1 });
    });
    afficher();

    await userEvent.click(await screen.findByRole("button", { name: "Décider" }));
    await userEvent.click(screen.getByRole("button", { name: "Semaine suivante" }));

    await waitFor(() => expect(avancerPartie).toHaveBeenCalledTimes(1));
    expect(ordre).toEqual(["réglages enregistrés", "semaine jouée"]);
  });

  it("n'annonce aucun succès quand la semaine n'a pas pu être jouée", async () => {
    avancerPartie.mockResolvedValue(fail("Impossible de jouer la semaine. Réessaie."));
    afficher();

    await userEvent.click(await screen.findByRole("button", { name: "Semaine suivante" }));

    await waitFor(() => expect(avancerPartie).toHaveBeenCalledWith("p1", 1, 0));
    await waitFor(() => expect(screen.getByRole("status")).toBeEmptyDOMElement());
  });

  it("n'annonce « Semaine jouée » et ne rend la main qu'une fois la nouvelle semaine relue", async () => {
    avancerPartie.mockResolvedValue(ok({ semaine: 1 }));
    afficher();
    const bouton = await screen.findByRole("button", { name: "Semaine suivante" });
    let relire: (r: unknown) => void = () => {};
    chargerPartie.mockReturnValueOnce(new Promise((resolve) => (relire = resolve)));
    await userEvent.click(bouton);

    await waitFor(() => expect(chargerPartie).toHaveBeenCalledTimes(2));
    expect(screen.getByRole("status")).toHaveTextContent("Calcul de la semaine…");
    expect(bouton).toHaveAttribute("aria-disabled", "true");

    relire(ok({ ...detail, partie: { ...detail.partie, semaine: 1 } }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Semaine jouée."));
    expect(bouton).toHaveAttribute("aria-disabled", "false");
  });

  it("résume la période depuis la semaine de départ réelle, même si l'écran était en retard", async () => {
    // L'écran montre la semaine 0, mais la partie était déjà à la 4 (jouée ailleurs) : +4 mène à la 8.
    avancerPartie.mockResolvedValue(ok({ semaine: 8 }));
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: "+4 semaines" }));
    expect(await screen.findByText("Contenu de la semaine depuis la semaine 4")).toBeInTheDocument();
  });

  it("relit la partie même quand la série échoue : une partie de ses semaines a pu être jouée", async () => {
    avancerPartie.mockResolvedValue(fail("La partie a avancé entre-temps. Recharge la page."));
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: "+13 semaines" }));
    await waitFor(() => expect(chargerPartie).toHaveBeenCalledTimes(2));
  });

  it("demande confirmation avant de quitter la page pendant le calcul, plus après", async () => {
    let terminer: (r: unknown) => void = () => {};
    avancerPartie.mockReturnValue(new Promise((resolve) => (terminer = resolve)));
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: "+13 semaines" }));
    await screen.findByText("Calcul de 13 semaines…");

    const pendant = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(pendant);
    expect(pendant.defaultPrevented).toBe(true);

    terminer(ok({ semaine: 13 }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("13 semaines jouées."));
    // L'écouteur est retiré par un effet, qui peut passer juste après l'affichage du message.
    await waitFor(() => {
      const apres = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(apres);
      expect(apres.defaultPrevented).toBe(false);
    });
  });

  it("jouer depuis les Livres ne remonte pas l'onglet : recherche et notions ouvertes restent", async () => {
    avancerPartie.mockResolvedValue(ok({ semaine: 1 }));
    montagesLivres.n = 0;
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: /^Livres/ }));
    await screen.findByText("Comptes : resultat");
    expect(montagesLivres.n).toBe(1);
    chargerPartie.mockResolvedValue(ok({ ...detail, partie: { ...detail.partie, semaine: 1 } }));
    await userEvent.click(screen.getByRole("button", { name: "Semaine suivante" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Semaine jouée."));
    expect(montagesLivres.n).toBe(1);
  });
});

describe("PartieView : adresse et onglet", () => {
  it("jouer depuis « Décider » ramène à « Ma semaine », où le résultat se lit, et la série peut être annulée", async () => {
    avancerPartie.mockResolvedValue(ok({ semaine: 13 }));
    revenirSemaine.mockResolvedValue(ok({ semaine: 0 }));
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: "Décider" }));
    await userEvent.click(screen.getByRole("button", { name: "+13 semaines" }));

    expect(await screen.findByText("Contenu de la semaine depuis la semaine 0")).toBeInTheDocument();
    expect(window.location.search).toBe("");

    await userEvent.click(screen.getByRole("button", { name: "Annuler la série" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("Partie ramenée au début de la partie."));
    expect(revenirSemaine).toHaveBeenCalledWith("p1", 0);
    expect(screen.queryByRole("button", { name: "Annuler la série" })).not.toBeInTheDocument();
  });

  it("le retour après un saut vers « Décider » ramène à « Ma semaine » au lieu de quitter la partie, et le saut mène au bon endroit", async () => {
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: "Négocier avec un labo" }));
    expect(await screen.findByText("Contenu des laboratoires")).toBeInTheDocument();
    expect(window.location.search).toBe("?onglet=decider");
    expect(document.getElementById("labos")).toHaveFocus();

    window.history.back();
    expect(await screen.findByText("Contenu de la semaine")).toBeInTheDocument();
    expect(window.location.search).toBe("");
  });

  it("n'a que trois onglets", async () => {
    afficher();
    const onglets = await screen.findByRole("group", { name: "Sections de la partie" });
    expect(within(onglets).getAllByRole("button").map((b) => b.textContent)).toEqual(["Ma semaine", "Décider", "Livres"]);
  });

  it.each([
    ["?onglet=reglages", "Contenu des réglages", "?onglet=decider"],
    ["?onglet=fournisseurs", "Contenu des laboratoires", "?onglet=decider"],
    ["?onglet=compta", "Comptes : resultat", "?onglet=livres"],
    ["?onglet=compta&vue=bilan&exercice=2027", "Comptes : bilan", "?onglet=livres&vue=bilan&exercice=2027"],
    ["?onglet=comprendre", "Contenu du glossaire", "?onglet=livres&vue=glossaire"],
    ["?onglet=tableau", "Contenu de la semaine", ""],
    ["?onglet=inconnu", "Contenu de la semaine", ""],
    ["?onglet=livres&vue=journal", "Comptes : journal", "?onglet=livres&vue=journal"],
  ])("l'adresse %s mène au bon endroit et se met à jour", async (adresse, contenu, attendue) => {
    window.history.replaceState(null, "", `/officine/p1${adresse}`);
    afficher();
    expect(await screen.findByText(contenu)).toBeInTheDocument();
    expect(window.location.search).toBe(attendue);
    if (adresse === "?onglet=fournisseurs") expect(document.getElementById("labos")).toHaveFocus();
  });

  it("la vue des Livres ne suit pas dans les autres onglets", async () => {
    window.history.replaceState(null, "", "/officine/p1?onglet=livres&vue=bilan&exercice=2027");
    afficher();
    await screen.findByText("Comptes : bilan");
    await userEvent.click(screen.getByRole("button", { name: "Décider" }));
    expect(window.location.search).toBe("?onglet=decider");
  });
});

describe("PartieView : explication d'un chiffre", () => {
  it("s'ouvre dans une feuille sans changer d'onglet, et le retour système la referme sans quitter la partie", async () => {
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: "Toucher la trésorerie" }));
    expect(await screen.findByRole("dialog", { name: "Ce que tu as en banque" })).toBeInTheDocument();
    expect(window.location.search).toBe("");

    window.history.back();
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Contenu de la semaine")).toBeInTheDocument();
  });
});

describe("PartieView : revenir en arrière depuis le menu", () => {
  it("écrit d'abord le réglage en attente, ramène à « Ma semaine » et l'annonce", async () => {
    const ordre: string[] = [];
    viderReglages.mockReset();
    viderReglages.mockImplementation(async () => void ordre.push("réglages enregistrés"));
    revenirSemaine.mockReset();
    revenirSemaine.mockImplementation(async () => {
      ordre.push("retour");
      return ok({ semaine: 6 });
    });
    chargerPartie.mockResolvedValue(ok({ ...detail, partie: { ...detail.partie, semaine: 10 } }));
    window.history.replaceState(null, "", "/officine/p1?onglet=decider");
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: "Gérer la partie" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /^Revenir/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Revenir à Année 1 · semaine 6" }));

    expect(await screen.findByText("Contenu de la semaine")).toBeInTheDocument();
    expect(ordre).toEqual(["réglages enregistrés", "retour"]);
    expect(revenirSemaine).toHaveBeenCalledWith("p1", 6);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Partie ramenée à « Année 1 · semaine 6 ».")).toHaveAttribute("role", "status");
    expect(window.location.search).toBe("");
  });
});

describe("PartieView : partie introuvable", () => {
  it("offre un lien de retour vers la liste des parties", async () => {
    afficher();
    expect(await screen.findByRole("heading", { level: 1, name: "Ma partie" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Officine/ })).toHaveAttribute("href", "/officine");
    expect(screen.getByText(/^Pas encore commencée · /)).toBeInTheDocument();
  });

  it("donne un titre et un chemin vers la liste, sans « Réessayer » ni nouvelle tentative", async () => {
    chargerPartie.mockResolvedValue(fail("Partie introuvable."));
    afficher(1); // comme dans l'app : une nouvelle tentative par défaut
    expect(await screen.findByRole("heading", { level: 1, name: "Partie introuvable" }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir mes parties" })).toHaveAttribute("href", "/officine");
    expect(screen.queryByRole("button", { name: "Réessayer" })).not.toBeInTheDocument();
    expect(chargerPartie).toHaveBeenCalledTimes(1);
  });

  it("garde « Réessayer » pour une erreur passagère, avec un message en français", async () => {
    chargerPartie.mockRejectedValue(new TypeError("Failed to fetch"));
    afficher();
    expect(await screen.findByRole("heading", { level: 1, name: "Partie indisponible" }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText(/Pas de connexion/)).toBeInTheDocument();
    expect(screen.queryByText(/Failed to fetch/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument();
  });

  it("n'affiche jamais un message technique brut (erreur qui ne vient pas du serveur de la partie)", async () => {
    chargerPartie.mockRejectedValue(new Error("An unexpected response was received from the server."));
    afficher();
    expect(await screen.findByRole("heading", { level: 1, name: "Partie indisponible" }, { timeout: 3000 })).toBeInTheDocument();
    expect(screen.getByText("Impossible de charger la partie. Réessaie.")).toBeInTheDocument();
    expect(screen.queryByText(/unexpected response/)).not.toBeInTheDocument();
  });
});

describe("PartieView : réglages encore en cours d'écriture", () => {
  it("jouer juste après avoir quitté « Décider » attend l'écriture partie au démontage", async () => {
    avancerPartie.mockResolvedValue(ok({ semaine: 1 }));
    afficher();
    const bouton = await screen.findByRole("button", { name: "Semaine suivante" });
    const terminer = fileOuverte(); // écriture partie au démontage de l'onglet, pas encore finie
    await userEvent.click(bouton);
    await new Promise((r) => setTimeout(r, 30));
    expect(avancerPartie).not.toHaveBeenCalled();

    terminer();
    await waitFor(() => expect(avancerPartie).toHaveBeenCalledWith("p1", 1, 0));
  });

  it("ne relit pas la partie pendant une écriture : la relecture rendrait les anciennes valeurs", async () => {
    const client = afficher();
    await screen.findByRole("button", { name: "Semaine suivante" });
    expect(chargerPartie).toHaveBeenCalledTimes(1);
    const terminer = fileOuverte();
    void client.invalidateQueries({ queryKey: ["officine"] });
    await new Promise((r) => setTimeout(r, 30));
    expect(chargerPartie).toHaveBeenCalledTimes(1);

    terminer();
    await waitFor(() => expect(chargerPartie).toHaveBeenCalledTimes(2));
  });
});

describe("PartieView : série interrompue", () => {
  it("dit combien de semaines ont été jouées quand la série échoue en route", async () => {
    avancerPartie.mockResolvedValue(fail("Impossible de jouer la semaine. Réessaie."));
    afficher();
    await screen.findByRole("button", { name: "+13 semaines" });
    chargerPartie.mockResolvedValue(ok({ ...detail, partie: { ...detail.partie, semaine: 5 } }));
    await userEvent.click(screen.getByRole("button", { name: "+13 semaines" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("5 semaines jouées sur 13 : la suite n'a pas pu être calculée."));
  });

  it("réponse perdue alors que toute la série a été jouée : l'annonce comme jouée, sans message d'échec", async () => {
    showErrorToast.mockClear();
    avancerPartie.mockResolvedValue(fail("hors ligne"));
    afficher();
    await screen.findByRole("button", { name: "+4 semaines" });
    chargerPartie.mockResolvedValue(ok({ ...detail, partie: { ...detail.partie, semaine: 4 } }));
    await userEvent.click(screen.getByRole("button", { name: "+4 semaines" }));
    await waitFor(() => expect(screen.getByRole("status")).toHaveTextContent("4 semaines jouées."));
    expect(showErrorToast).not.toHaveBeenCalled();
  });

  it("hors ligne, n'affirme pas que rien n'a été enregistré", async () => {
    showErrorToast.mockClear();
    avancerPartie.mockResolvedValue(fail("hors ligne"));
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: "Semaine suivante" }));
    await waitFor(() =>
      expect(showErrorToast).toHaveBeenCalledWith("Pas de connexion : la partie se remettra à jour à ton retour en ligne."),
    );
  });
});

describe("PartieView : relecture en échec", () => {
  it("garde la partie à l'écran avec « Réessayer », au lieu de la remplacer par une erreur", async () => {
    const client = afficher();
    await screen.findByText("Contenu de la semaine");
    chargerPartie.mockRejectedValue(new TypeError("Failed to fetch"));
    await client.invalidateQueries({ queryKey: ["officine"] });
    expect(await screen.findByText("Actualisation impossible : dernières données affichées.")).toBeInTheDocument();
    expect(screen.getByText("Contenu de la semaine")).toBeInTheDocument();

    chargerPartie.mockResolvedValue(ok(detail));
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    await waitFor(() => expect(screen.queryByText(/Actualisation impossible/)).not.toBeInTheDocument());
  });

  it("hors ligne à l'ouverture, dit « Partie indisponible » au lieu de rester sur des blocs gris", async () => {
    onlineManager.setOnline(false);
    try {
      chargerPartie.mockRejectedValue(new TypeError("Failed to fetch"));
      afficher();
      expect(await screen.findByRole("heading", { level: 1, name: "Partie indisponible" }, { timeout: 3000 })).toBeInTheDocument();
    } finally {
      onlineManager.setOnline(true);
    }
  });
});

describe("PartieView : mission guidée", () => {
  /** Mission 1 après `semaines`, avec ce prix ; le verdict est posé comme par le serveur. */
  function mission(semaines: number, prix: number, issue?: "reussie" | "ratee"): PartieDetail {
    const { etat: depart } = preparerMission(trouverMission("marge")!);
    const { etat: fin, rapports } = simulerSemaines({ ...depart, decisions: { ...depart.decisions, coefficientPrixNonRemboursable: prix } }, semaines);
    return {
      partie: { ...detail.partie, nom: "Mission 1 : Vendre plus, gagner moins", semaine: semaines },
      etat: { ...fin, mission: { id: "marge", issue } },
      dernierRapport: rapports.at(-1) ?? null,
      historique: rapports.map((r, i) => ({ ...r, semaine: i + 1 })) as PartieDetail["historique"],
    };
  }
  const barre = (nom: string) => within(screen.getByRole("group", { name: nom })).queryAllByRole("button").map((b) => b.textContent);

  beforeEach(() => {
    demarrerMission.mockReset();
    routeur.push.mockReset();
    routeur.replace.mockReset();
  });

  it("montre l'objectif, deux onglets, et jamais plus de semaines qu'il n'en reste", async () => {
    chargerPartie.mockResolvedValue(ok(mission(0, 0.88)));
    const client = afficher();
    expect(await screen.findByRole("heading", { name: /^Objectif : 95.000.€ de marge en 8 semaines/ })).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "Sections de la partie" })).getAllByRole("button").map((b) => b.textContent)).toEqual(["Ma semaine", "Décider"]);
    expect(barre("Jouer des semaines")).toEqual(["Semaine suivante", "+4 semaines"]);

    chargerPartie.mockResolvedValue(ok(mission(5, 0.88)));
    await client.invalidateQueries();
    expect(await screen.findByText("Semaine 5 sur 8")).toBeInTheDocument();
    expect(barre("Jouer des semaines")).toEqual(["Semaine suivante", "+3 semaines"]);

    chargerPartie.mockResolvedValue(ok(mission(7, 0.88)));
    await client.invalidateQueries();
    await screen.findByText("Semaine 7 sur 8");
    expect(barre("Jouer des semaines")).toEqual(["Semaine suivante"]);
  });

  it("« Décider » ne montre que les réglages de la mission, sans les labos ; l'adresse des Livres ramène à « Ma semaine »", async () => {
    window.history.replaceState(null, "", "/officine/p1?onglet=livres");
    chargerPartie.mockResolvedValue(ok(mission(1, 0.88)));
    afficher();
    expect(await screen.findByText("Contenu de la semaine")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Revoir mes choix" }));
    expect(await screen.findByText("Contenu des réglages")).toBeInTheDocument();
    expect(screen.queryByText("Contenu des laboratoires")).not.toBeInTheDocument();
  });

  it("à la dernière semaine, le bilan remplace l'écran, l'annonce et reçoit le focus", async () => {
    chargerPartie.mockResolvedValue(ok(mission(4, 1)));
    avancerPartie.mockImplementation(async () => {
      chargerPartie.mockResolvedValue(ok(mission(8, 1, "reussie")));
      return ok({ semaine: 8 });
    });
    afficher();
    await userEvent.click(await screen.findByRole("button", { name: "+4 semaines" }));
    const verdict = await screen.findByRole("heading", { name: "Mission réussie" });
    await waitFor(() => expect(verdict).toHaveFocus());
    expect(screen.getByRole("status")).toHaveTextContent("Mission réussie.");
    expect(screen.queryByRole("group", { name: "Sections de la partie" })).not.toBeInTheDocument();
    expect(barre("Suite de la mission")).toEqual(["Mission suivante", "Rejouer"]);

    demarrerMission.mockResolvedValue(ok({ id: "m2" }));
    await userEvent.click(screen.getByRole("button", { name: "Mission suivante" }));
    await waitFor(() => expect(routeur.push).toHaveBeenCalledWith("/officine/m2"));
    expect(demarrerMission).toHaveBeenCalledWith("stock", false);
  });

  it("ratée : « Rejouer » d'abord, et la nouvelle tentative prend la place de l'ancienne dans l'historique", async () => {
    chargerPartie.mockResolvedValue(ok(mission(8, 0.88, "ratee")));
    demarrerMission.mockResolvedValue(ok({ id: "neuve" }));
    afficher();
    expect(await screen.findByRole("heading", { name: "Mission ratée" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir les missions" })).toHaveAttribute("href", "/officine");
    await userEvent.click(screen.getByRole("button", { name: "Rejouer" }));
    await waitFor(() => expect(routeur.replace).toHaveBeenCalledWith("/officine/neuve"));
    expect(demarrerMission).toHaveBeenCalledWith("marge", true);
  });
});
