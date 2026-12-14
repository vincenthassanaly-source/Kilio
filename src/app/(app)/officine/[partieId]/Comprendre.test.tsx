import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compteDeResultat, ratiosSurCa } from "@/lib/officine/compta/etats";
import type { ComptabiliteDto, PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { GLOSSAIRE, LIBELLES_CONFIANCE, NIVEAUX_CONFIANCE } from "@/lib/officine/pedagogie/glossaire";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";

const lireComptabilite = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ lireComptabilite }));

import { Comprendre } from "./Comprendre";
import { Comptabilite } from "./Comptabilite";

const initial = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" }));
const jouees = simulerSemaines(initial, 12);

const partie = (semaine: number) => ({
  id: "11111111-1111-4111-8111-111111111111",
  nom: "Ma partie",
  typologie: "urbain" as const,
  semaine,
  dateDebut: "2027-01-04",
  dateJeu: "2027-01-04",
  parentId: null,
  majLe: "2027-01-05T10:00:00Z",
});

const detail = (semaines: number): PartieDetail => {
  const j = simulerSemaines(initial, semaines);
  return {
    partie: partie(semaines),
    etat: j.etat,
    dernierRapport: j.rapports[semaines - 1],
    historique: j.rapports.map((r) => ({ semaine: r.semaine + 1, debut: r.debut, chiffreAffaires: r.chiffreAffaires, margeBruteGlobale: r.margeBruteGlobale, tresorerie: r.tresorerie })),
  };
};

const depart: PartieDetail = { partie: partie(0), etat: initial, dernierRapport: null, historique: [] };

const resultat = compteDeResultat(jouees.pieces);
const compta = { compteDeResultat: resultat, ratios: ratiosSurCa(resultat) } as unknown as ComptabiliteDto;

function afficherAvecClient(d: PartieDetail, termeInitial?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const rendu = render(
    <QueryClientProvider client={client}>
      <Comprendre detail={d} termeInitial={termeInitial} />
    </QueryClientProvider>,
  );
  return { ...rendu, client };
}

/** Une semaine jouée, Savoir s'ouvre sur « Ma semaine » : le glossaire est dans l'autre vue. */
const ouvrirGlossaire = () => userEvent.click(screen.getByRole("button", { name: "Glossaire" }));

function afficher(d: PartieDetail, termeInitial?: string) {
  return afficherAvecClient(d, termeInitial);
}

beforeEach(() => {
  lireComptabilite.mockReset();
  lireComptabilite.mockResolvedValue({ ok: true, data: compta });
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("Comprendre", () => {
  it("n'a rien à expliquer avant la première semaine, mais offre déjà le glossaire", () => {
    afficher(depart);
    expect(screen.getByRole("heading", { name: "Rien à expliquer pour l'instant" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Indicateurs clés" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Glossaire" })).toBeInTheDocument();
    expect(lireComptabilite).not.toHaveBeenCalled();
  });

  it("écrit le sens des niveaux de confiance A, B, C et N, lisible sans survol, dès le départ de la partie", () => {
    afficher(depart);
    expect(screen.getByText("D'où viennent les chiffres et les règles ?")).toBeInTheDocument();
    for (const [niveau, texte] of Object.entries(LIBELLES_CONFIANCE)) {
      // Le niveau est dans un <strong> : on cherche la ligne par son texte propre (après « : »), puis on vérifie la ligne entière.
      const ligne = screen.getByText((contenu, element) => element?.tagName === "LI" && contenu.includes(texte));
      expect(ligne).toHaveTextContent(`${NIVEAUX_CONFIANCE[niveau as keyof typeof NIVEAUX_CONFIANCE]} (${niveau}) : ${texte}`);
    }
  });

  it("la légende se déplie par un `summary` de 44 px avec le chevron maison (pas le triangle natif)", () => {
    afficher(depart);
    const resume = screen.getByText("D'où viennent les chiffres et les règles ?").closest("summary") as HTMLElement;
    expect(resume.className).toMatch(/min-h-11/);
    expect(resume.className).toMatch(/list-none/);
    expect(resume.querySelector("svg")).not.toBeNull();
  });

  it("dit le niveau de confiance en mots clairs, et son sens dans le texte du badge (lu par un lecteur d'écran)", () => {
    afficher(detail(4));
    expect(screen.queryByText(/^Confiance [ABCN]/)).not.toBeInTheDocument();
    const badge = screen.getAllByText(/^(Source officielle|Source fiable|À recouper|Hypothèse du jeu)/, { selector: "span" })[0];
    expect(badge.textContent).toMatch(/^(Source officielle|Source fiable|À recouper|Hypothèse du jeu) : .{10,}/);
  });

  it("n'imbrique pas de carte dans la carte « Indicateurs clés » (filet seul, ni fond ni ombre)", () => {
    afficher(detail(4));
    const marge = screen.getByRole("article", { name: "Marge brute globale" });
    expect(marge.className).not.toMatch(/shadow-card/);
    expect(marge.className).not.toMatch(/bg-surface/);
  });

  it("partage la requête comptable de l'onglet Compta (même clé) : le grand livre n'est pas relu une seconde fois", async () => {
    const d = detail(4);
    // Lecture en attente : les deux onglets montés sur le même client demandent la comptabilité en même temps.
    lireComptabilite.mockReturnValue(new Promise(() => {}));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Comptabilite partieId={d.partie.id} semaine={d.partie.semaine} />
        <Comprendre detail={d} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(lireComptabilite).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(lireComptabilite).toHaveBeenCalledTimes(1);
    expect(client.getQueryCache().findAll({ queryKey: ["officine", "compta"] })).toHaveLength(1);
  });

  it("présente le débrief de la dernière semaine en 3 à 5 phrases", () => {
    const d = detail(4);
    afficher(d);
    const titre = screen.getByRole("heading", { name: /^Débrief du / });
    const bloc = titre.closest("section") as HTMLElement;
    const phrases = within(bloc).getAllByText(/./, { selector: "p" });
    expect(phrases.length).toBeGreaterThanOrEqual(3);
    expect(phrases.length).toBeLessThanOrEqual(5);
    expect(within(bloc).getByText(/^Conseil : /)).toBeInTheDocument();
  });

  it("affiche une carte par indicateur clé avec sa valeur et sa comparaison au secteur", () => {
    afficher(detail(4));
    for (const nom of ["Chiffre d'affaires", "Marge brute globale", "Trésorerie", "Jours de stock", "Taux de service", "Remise sur les génériques"]) {
      expect(screen.getByRole("heading", { level: 3, name: nom })).toBeInTheDocument();
    }
    const marge = screen.getByRole("article", { name: "Marge brute globale" });
    expect(within(marge).getByText(/de la moyenne CGP 2024 \(28,3 %\)/)).toBeInTheDocument();
    expect(within(marge).getByText(/^(Au-dessus|Proche|En dessous)$/)).toBeInTheDocument();
    expect(within(marge).getByText(/Source fiable/)).toBeInTheDocument();
    const service = screen.getByRole("article", { name: "Taux de service" });
    expect(within(service).getByText(/aucun verdict n'est possible/)).toBeInTheDocument();
  });

  it("déplie « Règle et source » : formule, règles, sources et niveaux de confiance", async () => {
    afficher(detail(4));
    const marge = screen.getByRole("article", { name: "Marge brute globale" });
    const bouton = within(marge).getByRole("button", { name: "Règle et source" });
    expect(bouton).toHaveAttribute("aria-expanded", "false");
    expect(within(marge).queryByText("Formule")).not.toBeInTheDocument();

    await userEvent.click(bouton);
    expect(bouton).toHaveAttribute("aria-expanded", "true");
    expect(within(marge).getByText("Formule")).toBeInTheDocument();
    expect(within(marge).getByText(/barème de la marge dégressive lissée/)).toBeInTheDocument();
    expect(within(marge).getByRole("link", { name: /Arrêté du 12 novembre 2018/ })).toHaveAttribute("href", expect.stringContaining("legifrance.gouv.fr"));
    expect(within(marge).getAllByText(/^(Source officielle|Source fiable|À recouper|Hypothèse du jeu)/).length).toBeGreaterThanOrEqual(4);
    expect(within(marge).getByText("Référence du secteur")).toBeInTheDocument();

    await userEvent.click(bouton);
    expect(within(marge).queryByText("Formule")).not.toBeInTheDocument();
  });

  it("ajoute l'EBE quand la comptabilité est chargée et que l'exercice est assez avancé", async () => {
    afficher(detail(12));
    expect(await screen.findByRole("heading", { level: 3, name: "EBE" })).toBeInTheDocument();
    expect(lireComptabilite).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", undefined, expect.any(Number));
  });

  it("explique pourquoi l'EBE manque au début de l'exercice", async () => {
    afficher(detail(3));
    await waitFor(() => expect(screen.getByText(/L'EBE apparaît après 8 semaines d'exercice/)).toBeInTheDocument());
    expect(screen.queryByRole("heading", { level: 3, name: "EBE" })).not.toBeInTheDocument();
  });

  it("signale un EBE impossible à calculer et permet de réessayer", async () => {
    lireComptabilite.mockResolvedValue({ ok: false, error: "Impossible de charger la comptabilité. Réessaie." });
    afficher(detail(12));
    expect(await screen.findByText(/L'EBE n'a pas pu être calculé/)).toBeInTheDocument();
    lireComptabilite.mockResolvedValue({ ok: true, data: compta });
    await userEvent.click(screen.getByRole("button", { name: "Réessayer" }));
    expect(await screen.findByRole("heading", { level: 3, name: "EBE" })).toBeInTheDocument();
  });
});

describe("glossaire", () => {
  it("liste toutes les notions, repliées", () => {
    afficher(depart);
    expect(screen.getByRole("status")).toHaveTextContent(`${GLOSSAIRE.length} notions sur ${GLOSSAIRE.length}`);
    const tfr = screen.getByRole("button", { name: /Tarif forfaitaire de responsabilité/ });
    expect(tfr).toHaveAttribute("aria-expanded", "false");
  });

  it("déplie une notion : définition, pourquoi c'est important, source et confiance", async () => {
    afficher(depart);
    await userEvent.click(screen.getByRole("button", { name: /Marge dégressive lissée/ }));
    expect(screen.getByText(/Barème qui fixe la marge de l'officine/)).toBeInTheDocument();
    expect(screen.getByText("Pourquoi c'est important")).toBeInTheDocument();
    expect(screen.getAllByText("Source officielle", { selector: "span" })[0]).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Arrêté du 12 novembre 2018/ })).toBeInTheDocument();
  });

  it("filtre par recherche, sans tenir compte des accents", async () => {
    afficher(depart);
    await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher une notion" }), "degressive");
    expect(screen.getByRole("button", { name: /Marge dégressive lissée/ })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Démarque/ })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(`1 notion sur ${GLOSSAIRE.length}`);

    await userEvent.clear(screen.getByRole("searchbox", { name: "Rechercher une notion" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher une notion" }), "zzzz");
    expect(screen.getByText("Aucune notion ne correspond à cette recherche.")).toBeInTheDocument();
  });

  it("trouve « fond de roulement » au singulier, dit quand les résultats ne sont que voisins, et propose de tout réafficher", async () => {
    afficher(depart);
    const champ = screen.getByRole("searchbox", { name: "Rechercher une notion" });
    await userEvent.type(champ, "fond de roulement");
    expect(screen.getByRole("button", { name: /^Fonds de roulement/ })).toBeInTheDocument();
    expect(screen.queryByText(/Aucune notion ne porte ce nom/)).not.toBeInTheDocument();

    await userEvent.clear(champ);
    await userEvent.type(champ, "trésorerie");
    // Dite dans la région annoncée, avec le nombre de résultats.
    expect(screen.getByRole("status")).toHaveTextContent("Aucune notion ne porte ce nom. Celles qui en parlent :")

    await userEvent.clear(champ);
    await userEvent.type(champ, "zzzz");
    await userEvent.click(screen.getByRole("button", { name: "Tout afficher" }));
    expect(champ).toHaveValue("");
    // Le bouton disparaît : le focus revient au champ au lieu de tomber sur la page.
    expect(champ).toHaveFocus();
    expect(screen.getByRole("status")).toHaveTextContent(`${GLOSSAIRE.length} notions sur ${GLOSSAIRE.length}`);
  });

  it("annonce honnêtement un chiffre voisin (fonds de roulement → Trésorerie) et, avant la première semaine, dit quand le chiffre apparaîtra", async () => {
    afficher(detail(4));
    await ouvrirGlossaire();
    await userEvent.click(screen.getByRole("button", { name: /^Fonds de roulement/ }));
    expect(screen.getByRole("button", { name: "Voir l'indicateur lié : Trésorerie" })).toBeInTheDocument();
    cleanup();
    afficher(depart);
    await userEvent.click(screen.getByRole("button", { name: /^Marge brute globale/ }));
    expect(screen.queryByRole("button", { name: "Voir le chiffre dans le jeu" })).not.toBeInTheDocument();
    expect(screen.getByText("Le chiffre apparaîtra après ta première semaine jouée.")).toBeInTheDocument();
  });

  it("ouvre d'emblée la notion demandée depuis le tableau de bord", () => {
    afficher(detail(4), "taux-de-service");
    expect(screen.getByRole("button", { name: /Taux de service/, expanded: true })).toBeInTheDocument();
    expect(screen.getByText(/Part de la demande que l'officine peut servir/)).toBeInTheDocument();
  });

  it("relie une carte d'indicateur à sa notion, et la notion au chiffre", async () => {
    afficher(detail(4));
    const marge = screen.getByRole("article", { name: "Marge brute globale" });
    await userEvent.click(within(marge).getByRole("button", { name: "Règle et source" }));
    await userEvent.click(within(marge).getByRole("button", { name: "Voir la notion : Marge brute globale" }));
    const notion = screen.getByRole("button", { name: /^Marge brute globale MBG$/, expanded: true });
    expect(notion).toBeInTheDocument();

    const scroll = vi.mocked(Element.prototype.scrollIntoView);
    scroll.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "Voir le chiffre dans le jeu" }));
    expect(scroll).toHaveBeenCalled();
  });

  it("déplace le focus avec le saut : sur la notion ouverte, puis sur la carte du chiffre", async () => {
    afficher(detail(4));
    const marge = screen.getByRole("article", { name: "Marge brute globale" });
    await userEvent.click(within(marge).getByRole("button", { name: "Règle et source" }));
    await userEvent.click(within(marge).getByRole("button", { name: "Voir la notion : Marge brute globale" }));
    expect(screen.getByRole("button", { name: /^Marge brute globale MBG$/, expanded: true })).toHaveFocus();

    await userEvent.click(screen.getByRole("button", { name: "Voir le chiffre dans le jeu" }));
    expect(marge).toHaveFocus();
  });

  it("avant 8 semaines, la notion d'EBE dit quand le chiffre apparaîtra au lieu d'un lien qui ne mène nulle part", async () => {
    afficher(detail(3));
    await waitFor(() => expect(screen.getAllByText(/L'EBE apparaît après 8 semaines/)).toHaveLength(1));
    await ouvrirGlossaire();
    await userEvent.click(screen.getByRole("button", { name: /^Excédent brut d'exploitation/ }));
    const notion = screen.getByRole("button", { name: /^Excédent brut d'exploitation/, expanded: true }).closest("li")!;
    expect(within(notion).getByText(/L'EBE apparaît après 8 semaines/)).toBeInTheDocument();
    expect(within(notion).queryByRole("button", { name: "Voir le chiffre dans le jeu" })).not.toBeInTheDocument();
  });

  it("sépare la semaine du glossaire, et garde la recherche d'une vue à l'autre", async () => {
    afficher(detail(4));
    expect(screen.getByRole("heading", { name: /^Débrief du / })).toBeInTheDocument();
    expect(screen.queryByRole("searchbox", { name: "Rechercher une notion" })).not.toBeInTheDocument();
    await ouvrirGlossaire();
    await userEvent.type(screen.getByRole("searchbox", { name: "Rechercher une notion" }), "marge");
    expect(screen.queryByRole("heading", { name: /^Débrief du / })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Ma semaine" }));
    await ouvrirGlossaire();
    expect(screen.getByRole("searchbox", { name: "Rechercher une notion" })).toHaveValue("marge");
  });
});
