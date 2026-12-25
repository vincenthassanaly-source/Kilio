import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { compteDeResultat, ratiosSurCa } from "@/lib/officine/compta/etats";
import type { ComptabiliteDto, PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";

const lireComptabilite = vi.hoisted(() => vi.fn());
vi.mock("@/app/actions/officine", () => ({ lireComptabilite }));

import { FeuilleExplication, type CibleExplication } from "./FeuilleExplication";
import { Livres } from "./Livres";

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

function afficher(d: PartieDetail, cible: CibleExplication, onClose = vi.fn()) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <FeuilleExplication cible={cible} detail={d} onClose={onClose} />
    </QueryClientProvider>,
  );
  return screen.getByRole("dialog");
}

beforeEach(() => {
  lireComptabilite.mockReset();
  lireComptabilite.mockResolvedValue({ ok: true, data: compta });
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(cleanup);

describe("FeuilleExplication : un chiffre du jeu", () => {
  it("réunit valeur, place dans le secteur, définition, formule et importance, le terme exact sous le libellé simple", () => {
    const feuille = afficher(detail(4), { cle: "margeBruteGlobale" });
    expect(feuille).toHaveAccessibleName("Ce que tu gagnes sur les ventes");
    expect(within(feuille).getByText("marge brute globale")).toBeInTheDocument();
    expect(within(feuille).getByText(/de la moyenne CGP 2024 \(28,3\s%\)/)).toBeInTheDocument();
    expect(within(feuille).getByText(/^(Au-dessus|Proche|En dessous)$/)).toBeInTheDocument();
    for (const titre of ["Ce que c'est", "Comment c'est calculé", "Pourquoi c'est important"]) {
      expect(within(feuille).getByRole("heading", { name: titre })).toBeInTheDocument();
    }
  });

  it("explique chacun des indicateurs clés, et dit quand aucun verdict n'est possible", () => {
    for (const cle of ["chiffreAffaires", "margeBruteGlobale", "tresorerie", "joursDeStock", "tauxDeService", "remiseGeneriques"] as const) {
      const feuille = afficher(detail(4), { cle });
      expect(within(feuille).getByRole("heading", { name: "Ce que c'est" })).toBeInTheDocument();
      expect(within(feuille).getByRole("heading", { name: "Comment c'est calculé" })).toBeInTheDocument();
      if (cle === "tauxDeService") expect(within(feuille).getByText(/aucun verdict n'est possible/)).toBeInTheDocument();
      cleanup();
    }
  });

  it("garde règles, sources et fiabilité repliées, puis les montre toutes avec le sens des niveaux", async () => {
    const feuille = afficher(detail(4), { cle: "margeBruteGlobale" });
    expect(within(feuille).queryByText(/^(Source officielle|Source fiable)/)).not.toBeInTheDocument();
    const bouton = within(feuille).getByRole("button", { name: "Règles, sources et fiabilité" });
    await userEvent.click(bouton);
    expect(bouton).toHaveAttribute("aria-expanded", "true");
    expect(within(feuille).getByText(/barème de la marge dégressive lissée/)).toBeInTheDocument();
    expect(within(feuille).getByRole("link", { name: /Arrêté du 12 novembre 2018/ })).toHaveAttribute("href", expect.stringContaining("legifrance.gouv.fr"));
    expect(within(feuille).getAllByText(/^(Source officielle|Source fiable|À recouper|Hypothèse du jeu)/).length).toBeGreaterThanOrEqual(4);
    expect(within(feuille).getByText("Moyennes du secteur")).toBeInTheDocument();
    await userEvent.click(bouton);
    expect(within(feuille).queryByText("Moyennes du secteur")).not.toBeInTheDocument();
  });

  it("une valeur donnée par l'écran (exercice, reprise) remplace celle de la semaine, sans la comparer au secteur", async () => {
    const feuille = afficher(detail(4), { cle: "margeBruteGlobale", valeur: "476 050 €", precision: "cumul de l'exercice" });
    expect(within(feuille).getByText(/476\s050\s€/)).toBeInTheDocument();
    expect(within(feuille).queryByText(/^(Au-dessus|Proche|En dessous)$/)).not.toBeInTheDocument();
    await userEvent.click(within(feuille).getByRole("button", { name: "Voir le chiffre de ta semaine" }));
    expect(within(feuille).getByText(/^(Au-dessus|Proche|En dessous)$/)).toBeInTheDocument();
  });

  it("avant la première semaine, explique la notion sans inventer de chiffre", () => {
    const feuille = afficher(depart, { cle: "margeBruteGlobale" });
    expect(within(feuille).getByText("Le chiffre apparaîtra après ta première semaine jouée.")).toBeInTheDocument();
    expect(within(feuille).getByRole("heading", { name: "Ce que c'est" })).toBeInTheDocument();
    expect(lireComptabilite).not.toHaveBeenCalled();
  });
});

describe("FeuilleExplication : notions voisines", () => {
  it("s'ouvrent dans la même feuille, avec un retour, et le focus suit le contenu", async () => {
    const feuille = afficher(detail(4), { cle: "margeBruteGlobale" });
    await userEvent.click(within(feuille).getByRole("button", { name: "Marge dégressive lissée" }));
    expect(feuille).toHaveAccessibleName("Marge dégressive lissée");
    expect(within(feuille).getByText(/Barème qui fixe la marge de l'officine/)).toBeInTheDocument();
    expect(within(feuille).getByRole("group", { name: "Marge dégressive lissée" })).toHaveFocus();
    await userEvent.click(within(feuille).getByRole("button", { name: "Revenir à : Ce que tu gagnes sur les ventes" }));
    expect(feuille).toHaveAccessibleName("Ce que tu gagnes sur les ventes");
  });

  it("relie une notion au chiffre qui la montre dans le jeu", async () => {
    const feuille = afficher(detail(4), { termeId: "taux-de-service" });
    expect(within(feuille).getByText(/Part de la demande que l'officine peut servir/)).toBeInTheDocument();
    await userEvent.click(within(feuille).getByRole("button", { name: "Voir le chiffre de ta semaine" }));
    expect(feuille).toHaveAccessibleName("Les demandes servies tout de suite");
  });
});

describe("FeuilleExplication : EBE", () => {
  it("montre l'EBE quand la comptabilité est chargée et que l'exercice est assez avancé", async () => {
    const feuille = afficher(detail(12), { cle: "ebe" });
    expect(await within(feuille).findByText(/^(Au-dessus|Proche|En dessous)$/)).toBeInTheDocument();
    expect(lireComptabilite).toHaveBeenCalledWith("11111111-1111-4111-8111-111111111111", undefined, expect.any(Number));
  });

  it("explique pourquoi l'EBE manque au début de l'exercice", async () => {
    const feuille = afficher(detail(3), { cle: "ebe" });
    await waitFor(() => expect(within(feuille).getByText(/L'EBE apparaît après 8 semaines d'exercice/)).toBeInTheDocument());
    expect(within(feuille).queryByText(/^(Au-dessus|Proche|En dessous)$/)).not.toBeInTheDocument();
  });

  it("signale un EBE impossible à calculer et permet de réessayer", async () => {
    lireComptabilite.mockResolvedValue({ ok: false, error: "Impossible de charger la comptabilité. Réessaie." });
    const feuille = afficher(detail(12), { cle: "ebe" });
    expect(await within(feuille).findByText(/L'EBE n'a pas pu être calculé/)).toBeInTheDocument();
    lireComptabilite.mockResolvedValue({ ok: true, data: compta });
    await userEvent.click(within(feuille).getByRole("button", { name: "Réessayer" }));
    expect(await within(feuille).findByText(/^(Au-dessus|Proche|En dessous)$/)).toBeInTheDocument();
  });

  it("partage la requête comptable des Livres (même clé) : le grand livre n'est pas relu une seconde fois", async () => {
    const d = detail(4);
    // Lecture en attente : l'écran et la feuille, montés sur le même client, demandent la comptabilité en même temps.
    lireComptabilite.mockReturnValue(new Promise(() => {}));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <Livres partieId={d.partie.id} semaine={d.partie.semaine} onExpliquer={vi.fn()} />
        <FeuilleExplication cible={{ cle: "ebe" }} detail={d} onClose={vi.fn()} />
      </QueryClientProvider>,
    );
    await waitFor(() => expect(lireComptabilite).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 50));
    expect(lireComptabilite).toHaveBeenCalledTimes(1);
    expect(client.getQueryCache().findAll({ queryKey: ["officine", "compta"] })).toHaveLength(1);
  });
});
