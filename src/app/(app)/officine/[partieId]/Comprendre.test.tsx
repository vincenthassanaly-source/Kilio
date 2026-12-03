import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compteDeResultat, ratiosSurCa } from "@/lib/officine/compta/etats";
import type { ComptabiliteDto, PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { GLOSSAIRE, LIBELLES_CONFIANCE } from "@/lib/officine/pedagogie/glossaire";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";

const lireComptabilite = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ lireComptabilite }));

import { Comprendre } from "./Comprendre";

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

function afficher(d: PartieDetail, termeInitial?: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <Comprendre detail={d} termeInitial={termeInitial} />
    </QueryClientProvider>,
  );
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
    expect(screen.getByText("Que veut dire « Confiance A, B, C ou N » ?")).toBeInTheDocument();
    for (const [niveau, texte] of Object.entries(LIBELLES_CONFIANCE)) {
      // Le niveau est dans un <strong> : on cherche la ligne par son texte propre (après « : »), puis on vérifie la ligne entière.
      const ligne = screen.getByText((contenu, element) => element?.tagName === "LI" && contenu.includes(texte));
      expect(ligne).toHaveTextContent(`${niveau} : ${texte}`);
    }
  });

  it("donne le sens du niveau dans le texte du badge (lu par un lecteur d'écran, pas seulement en infobulle)", () => {
    afficher(detail(4));
    const badge = screen.getAllByText(/^Confiance [ABCN]/)[0];
    expect(badge.textContent).toMatch(/Confiance [ABCN] : .{10,}/);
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
    expect(within(marge).getByText(/Confiance B/)).toBeInTheDocument();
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
    expect(within(marge).getAllByText(/Confiance [ABCN]/).length).toBeGreaterThanOrEqual(4);
    expect(within(marge).getByText("Référence du secteur")).toBeInTheDocument();

    await userEvent.click(bouton);
    expect(within(marge).queryByText("Formule")).not.toBeInTheDocument();
  });

  it("ajoute l'EBE quand la comptabilité est chargée et que l'exercice est assez avancé", async () => {
    afficher(detail(12));
    expect(await screen.findByRole("heading", { level: 3, name: "EBE" })).toBeInTheDocument();
    expect(lireComptabilite).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111");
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
    expect(screen.getByText("Confiance A")).toBeInTheDocument();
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
    await userEvent.click(screen.getByRole("button", { name: /^Excédent brut d'exploitation/ }));
    const notion = screen.getByRole("button", { name: /^Excédent brut d'exploitation/, expanded: true }).closest("li")!;
    expect(within(notion).getByText(/L'EBE apparaît après 8 semaines/)).toBeInTheDocument();
    expect(within(notion).queryByRole("button", { name: "Voir le chiffre dans le jeu" })).not.toBeInTheDocument();
  });

  it("mène de la tête de l'onglet à la recherche du glossaire", async () => {
    afficher(detail(4));
    await userEvent.click(screen.getByRole("button", { name: "Chercher une notion" }));
    expect(screen.getByRole("searchbox", { name: "Rechercher une notion" })).toHaveFocus();
  });
});
