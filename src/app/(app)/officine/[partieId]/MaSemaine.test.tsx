import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { trouverMission } from "@/lib/officine/missions/definitions";
import { preparerMission } from "@/lib/officine/missions/scenario";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { eurosEntiers } from "@/lib/officine/format";
import { fluxDeTresorerie } from "@/lib/officine/tresorerie";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";

const lireComptabilite = vi.hoisted(() => vi.fn(async () => ({ ok: true, data: { compteDeResultat: { ebe: 1234500 } } })));
vi.mock("@/app/actions/officine", () => ({ lireComptabilite }));

import type { Expliquer } from "./FeuilleExplication";
import { MaSemaine } from "./MaSemaine";

type Props = Partial<Parameters<typeof MaSemaine>[0]> & { detail: PartieDetail };
function afficher(props: Props) {
  return render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MaSemaine onExpliquer={vi.fn()} onDecider={vi.fn()} {...props} />
    </QueryClientProvider>,
  );
}
/** Ouvre une section repliée. */
const ouvrir = (titre: RegExp) => userEvent.click(screen.getByRole("button", { name: titre, expanded: false }));

const officine = genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" });
const initial = creerEtatInitial(officine);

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

afterEach(cleanup);

/** Espaces (insécables, fines) ramenées à l'espace simple : `eurosEntiers` en met entre les milliers et avant « € ». */
const espaces = (texte: string | null) => (texte ?? "").replace(/\s+/g, " ");

describe("MaSemaine", () => {
  it("présente la situation de départ avant la première semaine : trois chiffres, une chose à faire, l'emprunt replié", async () => {
    const onDecider = vi.fn();
    const { container } = afficher({ detail: { partie: partie(0), etat: initial, dernierRapport: null, historique: [] }, onDecider });
    const reprise = screen.getByRole("region", { name: "Ton officine à la reprise" });
    expect(within(reprise).getAllByRole("button")).toHaveLength(3);
    expect(container.querySelectorAll(".text-display")).toHaveLength(3);
    expect(within(reprise).getByText(/excédent brut d'exploitation \(EBE\) de référence/)).toBeInTheDocument();
    expect(screen.queryByText("mensualité")).not.toBeInTheDocument();
    await ouvrir(/^Emprunt et stock/);
    expect(screen.getByText("mensualité")).toBeInTheDocument();
    expect(screen.getByText("prêt de reprise")).toBeInTheDocument();

    await userEvent.click(within(screen.getByRole("region", { name: "Ce qui compte cette semaine" })).getByRole("button", { name: "Voir mes choix" }));
    expect(onDecider).toHaveBeenCalledWith("leviers");
  });

  it("au départ, dit que le stock est une valeur et relie les chiffres à leurs explications", async () => {
    const onExpliquer = vi.fn<Expliquer>();
    afficher({ detail: { partie: partie(0), etat: initial, dernierRapport: null, historique: [] }, onExpliquer });
    await userEvent.click(screen.getByRole("button", { name: /^Ce qui reste après les charges courantes/ }));
    expect(onExpliquer).toHaveBeenLastCalledWith(expect.objectContaining({ cle: "ebe", valeur: eurosEntiers(initial.profil.ebe) }));
    await ouvrir(/^Emprunt et stock/);
    await userEvent.click(screen.getByRole("button", { name: /^Ce que vaut ton stock/ }));
    expect(onExpliquer).toHaveBeenLastCalledWith(expect.objectContaining({ cle: "joursDeStock", valeur: eurosEntiers(initial.stockCout) }));
  });

  it("trois chiffres clés en grand, le libellé simple d'abord, le terme exact dessous ; un tap ouvre l'explication", async () => {
    const jouees = simulerSemaines(initial, 2);
    const onExpliquer = vi.fn<Expliquer>();
    const { container } = afficher({ detail: { partie: partie(2), etat: jouees.etat, dernierRapport: jouees.rapports[1], historique: [] }, onExpliquer });
    expect(container.querySelectorAll(".text-display")).toHaveLength(3);
    for (const [clair, exact, cle] of [
      ["Ce que tu as vendu", "chiffre d'affaires hors taxes", "chiffreAffaires"],
      ["Ce que tu gagnes sur les ventes", "marge brute globale", "margeBruteGlobale"],
      ["Ce que tu as en banque", "trésorerie", "tresorerie"],
    ]) {
      const ligne = screen.getByRole("button", { name: new RegExp(`^${clair}`) });
      expect(within(ligne).getByText(exact)).toBeInTheDocument();
      await userEvent.click(ligne);
      expect(onExpliquer).toHaveBeenLastCalledWith({ cle });
    }
  });

  it("range les autres chiffres dans une section repliée : dettes et créances (BFR, fonds de roulement), stock et sa cible, EBE lu à l'ouverture", async () => {
    const jouees = simulerSemaines(initial, 2);
    const onExpliquer = vi.fn<Expliquer>();
    lireComptabilite.mockClear();
    afficher({ detail: { partie: partie(2), etat: jouees.etat, dernierRapport: jouees.rapports[1], historique: [] }, onExpliquer });
    expect(screen.queryByText("couverture du stock")).not.toBeInTheDocument();
    expect(lireComptabilite).not.toHaveBeenCalled(); // repliée, la comptabilité n'est pas chargée pour rien
    await ouvrir(/^Les autres chiffres/);
    expect(screen.getByText("couverture du stock")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^Visé : ${jouees.etat.decisions.joursStockCible} jours`))).toBeInTheDocument();
    expect(await screen.findByText(/12\s345\s€/)).toBeInTheDocument();
    for (const [nom, cible] of [
      [/^Les demandes servies tout de suite/, { cle: "tauxDeService" }],
      [/^Ce que les labos te remisent/, { cle: "remiseGeneriques" }],
      [/^Ce qu'on te doit encore/, expect.objectContaining({ termeId: "tiers-payant", notions: ["bfr"] })],
      [/^Ce que tu dois encore/, expect.objectContaining({ termeId: "bfr", notions: expect.arrayContaining(["fonds-de-roulement"]) })],
    ] as const) {
      await userEvent.click(screen.getByRole("button", { name: nom }));
      expect(onExpliquer).toHaveBeenLastCalledWith(cible);
    }
  });

  it("n'affiche ni badge de fiabilité, ni source, ni lien « Comprendre » sur l'écran", async () => {
    const jouees = simulerSemaines(initial, 2);
    afficher({ detail: { partie: partie(2), etat: jouees.etat, dernierRapport: jouees.rapports[1], historique: [] } });
    for (const b of screen.getAllByRole("button", { expanded: false })) await userEvent.click(b);
    expect(screen.queryByText(/^(Source officielle|Source fiable|À recouper|Hypothèse du jeu)/)).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Comprendre/ })).not.toBeInTheDocument();
  });

  it("garde une place à l'objectif de mission en tête d'écran, et n'affiche rien sans lui", () => {
    const detail: PartieDetail = { partie: partie(0), etat: initial, dernierRapport: null, historique: [] };
    const { container } = afficher({ detail, objectif: <p>Objectif</p> });
    expect(container.firstElementChild?.firstElementChild).toHaveTextContent("Objectif");
    cleanup();
    expect(afficher({ detail }).container.firstElementChild?.firstElementChild).toHaveAttribute("aria-label", "Ce qui compte cette semaine");
  });

  it("mission du tiers payant : l'argent encore dû et le rejet de la semaine se lisent d'un coup", () => {
    const { etat, rapports } = simulerSemaines(preparerMission(trouverMission("tiers-payant")!).etat, 7);
    const detail = { partie: partie(7), etat, dernierRapport: rapports[6], historique: rapports.map((r, i) => ({ ...r, semaine: i + 1 })) };
    const { container } = afficher({ detail, chiffres: ["creancesTiersPayant", "joursDeStock"] });
    expect(espaces(container.textContent)).toContain(espaces(`à encaisser, tiers payant) : ${eurosEntiers(rapports[6].creancesTiersPayant)}`));
    // Deux semaines de rejets : le montant bloqué reste dit, même quand l'alerte de la semaine est passée.
    expect(espaces(container.textContent)).toMatch(/Dont \d\d \d{3} € bloqués par des factures rejetées/);
    expect(screen.getByText(/^Rejet de factures par les complémentaires santé/)).toBeInTheDocument();
  });

  it("mission des labos : la remise moyenne se lit dès le départ", () => {
    const { etat } = preparerMission(trouverMission("labos")!);
    afficher({ detail: { partie: partie(0), etat, dernierRapport: null, historique: [] }, chiffres: ["remiseGeneriques", "margeBruteGlobale"] });
    expect(espaces(screen.getByRole("region", { name: "Au départ" }).textContent)).toContain("20,0 %");
  });

  it("en mission : l'objectif, les seuls chiffres utiles et rien du secondaire", () => {
    const jouees = simulerSemaines(initial, 3);
    const detail: PartieDetail = { partie: partie(3), etat: jouees.etat, dernierRapport: jouees.rapports[2], historique: [] };
    afficher({ detail, objectif: <p>Objectif</p>, chiffres: ["joursDeStock", "tresorerie"] });
    expect(screen.getByText("Objectif")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Semaine 3" })).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByRole("region", { name: "Ce qui compte cette semaine" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /débrief/ })).not.toBeInTheDocument();
  });

  it("raconte la semaine dans le débrief replié, en 3 à 5 phrases, avec un conseil", async () => {
    const jouees = simulerSemaines(initial, 4);
    afficher({ detail: { partie: partie(4), etat: jouees.etat, dernierRapport: jouees.rapports[3], historique: [] } });
    expect(screen.queryByText(/^Conseil : /)).not.toBeInTheDocument();
    await ouvrir(/^Le débrief complet/);
    const bloc = screen.getByRole("region", { name: "Le débrief complet" });
    const phrases = within(bloc).getAllByText(/./, { selector: "p" });
    expect(phrases.length).toBeGreaterThanOrEqual(3);
    expect(phrases.length).toBeLessThanOrEqual(5);
    expect(within(bloc).getByText(/^Conseil : /)).toBeInTheDocument();
  });

  it("compare la trésorerie de la première semaine à celle de la reprise", () => {
    const jouees = simulerSemaines(initial, 1);
    const ouverture = initial.soldes["512"] ?? 0;
    afficher({ detail: { partie: partie(1), etat: jouees.etat, dernierRapport: jouees.rapports[0], historique: [], tresorerieOuverture: ouverture } });
    expect(screen.getByText(/depuis la reprise$/)).toBeInTheDocument();
  });

  it("résume la dernière semaine jouée avec ses indicateurs et ses graphiques", async () => {
    const jouees = simulerSemaines(initial, 4);
    const detail: PartieDetail = {
      partie: partie(4),
      etat: jouees.etat,
      dernierRapport: jouees.rapports[3],
      historique: jouees.rapports.map((r) => ({
        semaine: r.semaine + 1,
        debut: r.debut,
        chiffreAffaires: r.chiffreAffaires,
        margeBruteGlobale: r.margeBruteGlobale,
        tresorerie: r.tresorerie,
      })),
    };
    afficher({ detail: detail });
    expect(screen.getByRole("heading", { name: /Semaine du 25 janv\. au 31 janv\./ })).toBeInTheDocument();
    await ouvrir(/^Les autres chiffres/);
    await ouvrir(/^Ventes de la semaine/);
    for (const libelle of ["chiffre d'affaires hors taxes", "marge brute globale", "trésorerie", "couverture du stock", "à encaisser, tiers payant", "à payer aux fournisseurs"]) {
      expect(screen.getAllByText(libelle).length).toBeGreaterThan(0);
    }
    // Semaine sans jour férié : profil habituel dit en une phrase, pas de barres identiques d'une semaine à l'autre.
    expect(screen.queryByRole("list", { name: "Chiffre d'affaires par jour" })).not.toBeInTheDocument();
    expect(screen.getByText(/Semaine ordinaire/)).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /^Évolution de la trésorerie\./ })).toBeInTheDocument();
  });

  it("annonce la réforme de la semaine du 20 janvier 2027", () => {
    const jouees = simulerSemaines(initial, 3);
    const detail: PartieDetail = { partie: partie(3), etat: jouees.etat, dernierRapport: jouees.rapports[2], historique: [] };
    afficher({ detail: detail });
    expect(screen.getByRole("heading", { name: "Baisse du plancher de marge des grossistes-répartiteurs" })).toBeInTheDocument();
    // La réforme a son propre paragraphe : l'alerte ne la répète pas.
    expect(jouees.rapports[2].alertes.some((a) => a.startsWith("Réforme en vigueur"))).toBe(true);
    expect(screen.queryByText(/Réforme en vigueur/)).not.toBeInTheDocument();
  });

  describe("après une série de semaines jouées d'un coup", () => {
    const jouees = simulerSemaines(initial, 13);
    // Comme en base : la ligne d'une semaine est numérotée par le nombre de semaines jouées (1 à 13), pas par l'index interne du rapport.
    const historique = jouees.rapports.map((r, i) => ({
      semaine: i + 1,
      debut: r.debut,
      chiffreAffaires: r.chiffreAffaires,
      margeBruteGlobale: r.margeBruteGlobale,
      tresorerie: r.tresorerie,
      alertes: r.alertes,
      joursOuvres: r.joursOuvres,
    }));
    // Trésorerie d'ouverture lue côté serveur (pièce de la semaine 0) : le résumé a un point de départ même après un rechargement.
    const detail: PartieDetail = { partie: partie(13), etat: jouees.etat, dernierRapport: jouees.rapports[12], historique, tresorerieOuverture: initial.soldes["512"] };

    it("résume la période : les alertes et réformes des semaines sautées ne disparaissent plus", () => {
      afficher({ detail: detail, periodeJouee: { depuis: 0 } });
      expect(screen.getByRole("heading", { name: "Pendant ces 13 semaines" })).toBeInTheDocument();
      expect(screen.getByText("À retenir sur la période")).toBeInTheDocument();
      // La réforme du 20 janvier 2027 (semaine 3) n'est plus « perdue » après +13.
      expect(screen.getAllByText(/Réforme en vigueur/).length).toBeGreaterThan(0);
    });

    it("dit combien de semaines dure une alerte qui revient, au lieu de ne la citer qu'une fois", () => {
      const repete = historique.map((p, i) => (i >= 4 && i <= 6 ? { ...p, alertes: [...(p.alertes ?? []), "Stock bas : des ventes sont perdues."] } : p));
      afficher({ detail: { ...detail, historique: repete }, periodeJouee: { depuis: 0 } });
      expect(screen.getByText(/semaines 5 à 7 \(3 semaines\)/)).toBeInTheDocument();
    });

    it("part de la situation de reprise après « +13 » depuis la semaine 0, au lieu de répéter les chiffres de la semaine", () => {
      afficher({ detail: detail, periodeJouee: { depuis: 0 } });
      const resume = screen.getByRole("region", { name: "Pendant ces 13 semaines" });
      expect(espaces(resume.textContent)).toContain(espaces(`${eurosEntiers(initial.soldes["512"] ?? 0)} → ${eurosEntiers(jouees.rapports[12].tresorerie)}`));
      expect(espaces(resume.textContent)).toContain(espaces(`${eurosEntiers(Math.round(initial.profil.chiffreAffaires / 52))} →`));
      expect(resume).toHaveTextContent(/situation de reprise/);
    });

    it("compare des moyennes par semaine et signale les semaines incomplètes (lundi de Pâques)", () => {
      afficher({ detail: detail, periodeJouee: { depuis: 0 } });
      const resume = screen.getByRole("region", { name: "Pendant ces 13 semaines" });
      expect(resume).toHaveTextContent("Chiffre d'affaires moyen par semaine");
      expect(resume).toHaveTextContent(/1 semaine incomplète : semaine du 29 mars \(5 jours d'ouverture\)/);
    });

    it("« Annuler ces 13 semaines… » : le focus va sur « Garder ces semaines », puis revient au lien", async () => {
      afficher({ detail: detail, periodeJouee: { depuis: 0 }, onAnnulerPeriode: vi.fn() });
      await userEvent.click(screen.getByRole("button", { name: "Annuler ces 13 semaines…" }));
      expect(screen.getByRole("button", { name: "Garder ces semaines" })).toHaveFocus();
      await userEvent.click(screen.getByRole("button", { name: "Garder ces semaines" }));
      expect(screen.getByRole("button", { name: "Annuler ces 13 semaines…" })).toHaveFocus();
    });

    it("n'affiche pas ce résumé sans série jouée d'un coup", () => {
      afficher({ detail: detail });
      expect(screen.queryByRole("heading", { name: /Pendant ces/ })).not.toBeInTheDocument();
    });

    it("dit si la trésorerie et le chiffre d'affaires ont bougé depuis la semaine précédente", () => {
      afficher({ detail: detail });
      expect(screen.getByText(/écarts avec la semaine précédente/)).toBeInTheDocument();
      for (const nom of [/^Ce que tu as vendu/, /^Ce que tu gagnes sur les ventes/, /^Ce que tu as en banque/]) {
        expect(screen.getByRole("button", { name: nom }).textContent).toMatch(/[+−]\d/);
      }
    });
  });

  describe("écart de trésorerie de la semaine", () => {
    // Semaine 8 (fin février) : salaires, charges et échéance du prêt font chuter la trésorerie.
    const jouees = simulerSemaines(initial, 8);
    const avant = simulerSemaines(initial, 7).etat.soldes["512"] ?? 0;
    const rapport = { ...jouees.rapports[7], alertes: [] };
    const derniere = jouees.pieces.filter((p) => p.id.startsWith("S7-"));
    const detail: PartieDetail = {
      partie: partie(8),
      etat: jouees.etat,
      dernierRapport: rapport,
      historique: [7, 8].map((n) => ({ semaine: n, debut: jouees.rapports[n - 1].debut, chiffreAffaires: 0, margeBruteGlobale: 0, tresorerie: n === 8 ? rapport.tresorerie : avant })),
      fluxTresorerie: fluxDeTresorerie(derniere),
    };

    it("fin de mois (semaine 8) : n'écrit plus « Rien à signaler » à côté d'une forte baisse, il dit d'où vient l'écart", () => {
      afficher({ detail: detail });
      expect(screen.queryByText("Rien à signaler cette semaine.")).not.toBeInTheDocument();
      const ecart = rapport.tresorerie - avant;
      expect(ecart).toBeLessThan(0);
      const phrase = espaces(`Ta banque : −${eurosEntiers(-ecart)} cette semaine. D'où vient l'écart :`);
      expect(screen.getByText((_, el) => el?.tagName === "P" && espaces(el.textContent) === phrase)).toBeInTheDocument();
      for (const poste of ["Encaissé (comptoir et tiers payant)", "Fournisseurs réglés", "Mensualité d'emprunt", "Personnel, loyer, charges, TVA et impôts"]) {
        expect(screen.getByText(poste)).toBeInTheDocument();
      }
      expect(within(screen.getByRole("region", { name: "Ce qui a changé" })).getByText("Fournisseurs réglés")).toBeInTheDocument();
    });

    it("reste discret pour une semaine ordinaire (semaine 2, sans fin de mois) : l'explication est l'exception", () => {
      const deux = simulerSemaines(initial, 2);
      const flux = fluxDeTresorerie(deux.pieces.filter((p) => p.id.startsWith("S1-")));
      // Écart réel de la semaine 2 : +16 562 €, soit 43 % d'une semaine de CA de référence. Il ne mérite pas d'alerte.
      expect(Math.abs(flux.encaissements - flux.fournisseurs - flux.emprunt - flux.charges)).toBeGreaterThan((0.25 * initial.profil.chiffreAffaires) / 52);
      afficher({ detail: { partie: partie(2), etat: deux.etat, dernierRapport: { ...deux.rapports[1], alertes: [] }, historique: [], fluxTresorerie: flux } });
      expect(screen.getByText("Rien à signaler cette semaine.")).toBeInTheDocument();
    });

    it("ne dit pas « Rien à signaler » quand le détail de la trésorerie n'a pas pu être lu", () => {
      afficher({ detail: { ...detail, fluxTresorerie: null, fluxTresorerieIndisponible: true } });
      expect(screen.queryByText("Rien à signaler cette semaine.")).not.toBeInTheDocument();
      expect(screen.getByText(/détail de la trésorerie n'a pas pu être chargé/)).toBeInTheDocument();
    });
  });

  it("dit que la répartition des ventes par jour est un profil type, et n'imbrique pas de cartes dans les cartes", async () => {
    const jouees = simulerSemaines(initial, 2);
    const { container } = afficher({ detail: { partie: partie(2), etat: jouees.etat, dernierRapport: jouees.rapports[1], historique: [] } });
    await ouvrir(/^Ventes de la semaine/);
    expect(screen.getByText(/profil habituel/)).toBeInTheDocument();
    expect(container.querySelectorAll("section .shadow-card")).toHaveLength(0);
  });

  it("montre les barres par jour la semaine du lundi de Pâques, qui s'écarte du profil", async () => {
    const jouees = simulerSemaines(initial, 13);
    const paques = jouees.rapports[12];
    expect(paques.debut).toBe("2027-03-29");
    afficher({ detail: { partie: partie(13), etat: jouees.etat, dernierRapport: paques, historique: [] } });
    await ouvrir(/^Ventes de la semaine/);
    expect(screen.getByRole("list", { name: "Chiffre d'affaires par jour" })).toBeInTheDocument();
    expect(screen.getByText(/Lundi de Pâques/)).toBeInTheDocument();
  });

  it("signale un découvert en rouge, en tête, avec quoi faire, sans répéter l'alerte plus bas", () => {
    const jouees = simulerSemaines(initial, 1);
    const rapport = { ...jouees.rapports[0], tresorerie: -5000, alertes: ["Découvert bancaire : la trésorerie est négative."] };
    afficher({ detail: { partie: partie(1), etat: jouees.etat, dernierRapport: rapport, historique: [] } });
    expect(screen.getByRole("heading", { name: "Ton compte est à découvert" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Baisser le stock visé" })).toBeInTheDocument();
    expect(screen.queryByText("Découvert bancaire : la trésorerie est négative.")).not.toBeInTheDocument();
    expect(screen.getByText(/-50\s?€/)).toHaveClass("text-alert");
  });

  it("garde dans « Ce qui a changé » les alertes que la priorité ne dit pas", () => {
    const jouees = simulerSemaines(initial, 1);
    const rapport = { ...jouees.rapports[0], tresorerie: -5000, alertes: ["Découvert bancaire : la trésorerie est négative.", "Rejet de factures par une complémentaire."] };
    afficher({ detail: { partie: partie(1), etat: jouees.etat, dernierRapport: rapport, historique: [] } });
    expect(within(screen.getByRole("region", { name: "Ce qui a changé" })).getByText("Rejet de factures par une complémentaire.")).toBeInTheDocument();
  });
});
