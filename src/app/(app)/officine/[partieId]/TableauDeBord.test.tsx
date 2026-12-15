import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { eurosEntiers } from "@/lib/officine/format";
import { fluxDeTresorerie } from "@/lib/officine/tresorerie";
import { genererOfficine } from "@/lib/officine/scenarios/reprise";
import { TableauDeBord } from "./TableauDeBord";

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

describe("TableauDeBord", () => {
  it("présente la situation de départ avant la première semaine", () => {
    const detail: PartieDetail = { partie: partie(0), etat: initial, dernierRapport: null, historique: [] };
    render(<TableauDeBord detail={detail} />);
    expect(screen.getByRole("heading", { name: "Ton officine à la reprise" })).toBeInTheDocument();
    expect(screen.getByText("EBE de référence")).toBeInTheDocument();
    expect(screen.getByText("Mensualité")).toBeInTheDocument();
    expect(screen.getByText(/Aucune semaine n'a encore été jouée/)).toBeInTheDocument();
  });

  it("au départ, dit que le stock est une valeur et relie les chiffres à leurs notions", async () => {
    const detail: PartieDetail = { partie: partie(0), etat: initial, dernierRapport: null, historique: [] };
    const onComprendre = vi.fn();
    render(<TableauDeBord detail={detail} onComprendre={onComprendre} />);
    expect(screen.getByText("Stock (valeur)")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Comprendre : Excédent brut d'exploitation" }));
    expect(onComprendre).toHaveBeenLastCalledWith("ebe");
    await userEvent.click(screen.getByRole("button", { name: "Comprendre : Rotation et jours de stock" }));
    expect(onComprendre).toHaveBeenLastCalledWith("rotation-jours-de-stock");
  });

  it("explique trésorerie et dettes fournisseurs (fonds de roulement, BFR) et nomme la couverture du stock avec sa cible", async () => {
    const jouees = simulerSemaines(initial, 2);
    const onComprendre = vi.fn();
    render(<TableauDeBord detail={{ partie: partie(2), etat: jouees.etat, dernierRapport: jouees.rapports[1], historique: [] }} onComprendre={onComprendre} />);
    expect(screen.getByText("Couverture du stock")).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`^Visé : ${jouees.etat.decisions.joursStockCible} jours`))).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Comprendre : Fonds de roulement" }));
    expect(onComprendre).toHaveBeenLastCalledWith("fonds-de-roulement");
    await userEvent.click(screen.getByRole("button", { name: "Comprendre : Besoin en fonds de roulement" }));
    expect(onComprendre).toHaveBeenLastCalledWith("bfr");
  });

  it("compare la trésorerie de la première semaine à celle de la reprise", () => {
    const jouees = simulerSemaines(initial, 1);
    const ouverture = initial.soldes["512"] ?? 0;
    render(
      <TableauDeBord detail={{ partie: partie(1), etat: jouees.etat, dernierRapport: jouees.rapports[0], historique: [], tresorerieOuverture: ouverture }} />,
    );
    expect(screen.getByText(/depuis la reprise$/)).toBeInTheDocument();
  });

  it("résume la dernière semaine jouée avec ses indicateurs et ses graphiques", () => {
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
    render(<TableauDeBord detail={detail} />);
    expect(screen.getByRole("heading", { name: /Semaine du 25 janv\. au 31 janv\./ })).toBeInTheDocument();
    for (const libelle of ["Chiffre d'affaires", "Marge brute globale", "Trésorerie", "Couverture du stock", "À encaisser (tiers payant)", "À payer (fournisseurs)"]) {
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
    render(<TableauDeBord detail={detail} />);
    expect(screen.getByRole("heading", { name: "Baisse du plancher de marge des grossistes-répartiteurs" })).toBeInTheDocument();
    // La réforme a son propre bloc : « À retenir » ne la répète pas.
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
      render(<TableauDeBord detail={detail} periodeJouee={{ depuis: 0 }} />);
      expect(screen.getByRole("heading", { name: "Pendant ces 13 semaines" })).toBeInTheDocument();
      expect(screen.getByText("À retenir sur la période")).toBeInTheDocument();
      // La réforme du 20 janvier 2027 (semaine 3) n'est plus « perdue » après +13.
      expect(screen.getAllByText(/Réforme en vigueur/).length).toBeGreaterThan(0);
    });

    it("dit combien de semaines dure une alerte qui revient, au lieu de ne la citer qu'une fois", () => {
      const repete = historique.map((p, i) => (i >= 4 && i <= 6 ? { ...p, alertes: [...(p.alertes ?? []), "Stock bas : des ventes sont perdues."] } : p));
      render(<TableauDeBord detail={{ ...detail, historique: repete }} periodeJouee={{ depuis: 0 }} />);
      expect(screen.getByText(/semaines 5 à 7 \(3 semaines\)/)).toBeInTheDocument();
    });

    it("part de la situation de reprise après « +13 » depuis la semaine 0, au lieu de répéter la carte de la semaine", () => {
      render(<TableauDeBord detail={detail} periodeJouee={{ depuis: 0 }} />);
      const resume = screen.getByRole("region", { name: "Pendant ces 13 semaines" });
      expect(espaces(resume.textContent)).toContain(espaces(`${eurosEntiers(initial.soldes["512"] ?? 0)} → ${eurosEntiers(jouees.rapports[12].tresorerie)}`));
      expect(espaces(resume.textContent)).toContain(espaces(`${eurosEntiers(Math.round(initial.profil.chiffreAffaires / 52))} →`));
      expect(resume).toHaveTextContent(/situation de reprise/);
    });

    it("compare des moyennes par semaine et signale les semaines incomplètes (lundi de Pâques)", () => {
      render(<TableauDeBord detail={detail} periodeJouee={{ depuis: 0 }} />);
      const resume = screen.getByRole("region", { name: "Pendant ces 13 semaines" });
      expect(resume).toHaveTextContent("Chiffre d'affaires moyen par semaine");
      expect(resume).toHaveTextContent(/1 semaine incomplète : semaine du 29 mars \(5 jours d'ouverture\)/);
    });

    it("« Annuler ces 13 semaines… » : le focus va sur « Garder ces semaines », puis revient au lien", async () => {
      render(<TableauDeBord detail={detail} periodeJouee={{ depuis: 0 }} onAnnulerPeriode={vi.fn()} />);
      await userEvent.click(screen.getByRole("button", { name: "Annuler ces 13 semaines…" }));
      expect(screen.getByRole("button", { name: "Garder ces semaines" })).toHaveFocus();
      await userEvent.click(screen.getByRole("button", { name: "Garder ces semaines" }));
      expect(screen.getByRole("button", { name: "Annuler ces 13 semaines…" })).toHaveFocus();
    });

    it("n'affiche pas ce résumé sans série jouée d'un coup", () => {
      render(<TableauDeBord detail={detail} />);
      expect(screen.queryByRole("heading", { name: /Pendant ces/ })).not.toBeInTheDocument();
    });

    it("dit si la trésorerie et le chiffre d'affaires ont bougé depuis la semaine précédente", () => {
      render(<TableauDeBord detail={detail} />);
      expect(screen.getAllByText(/vs semaine précédente/).length).toBe(2); // chiffre d'affaires et trésorerie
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

    it("fin de mois (semaine 8) : n'écrit plus « Rien à signaler » à côté d'une forte baisse, il dit d'où vient l'écart, avec un lien Comprendre", async () => {
      const onComprendre = vi.fn();
      render(<TableauDeBord detail={detail} onComprendre={onComprendre} />);
      expect(screen.queryByText("Rien à signaler cette semaine.")).not.toBeInTheDocument();
      const ecart = rapport.tresorerie - avant;
      expect(ecart).toBeLessThan(0);
      const phrase = espaces(`Trésorerie : −${eurosEntiers(-ecart)} cette semaine. D'où vient l'écart :`);
      expect(screen.getByText((_, el) => el?.tagName === "P" && espaces(el.textContent) === phrase)).toBeInTheDocument();
      for (const poste of ["Encaissé (comptoir et tiers payant)", "Fournisseurs réglés", "Mensualité d'emprunt", "Personnel, loyer, charges, TVA et impôts"]) {
        expect(screen.getByText(poste)).toBeInTheDocument();
      }
      const aRetenir = screen.getByRole("region", { name: "À retenir" });
      await userEvent.click(within(aRetenir).getByRole("button", { name: "Comprendre : Besoin en fonds de roulement" }));
      expect(onComprendre).toHaveBeenLastCalledWith("bfr");
    });

    it("reste discret pour une semaine ordinaire (semaine 2, sans fin de mois) : l'explication est l'exception", () => {
      const deux = simulerSemaines(initial, 2);
      const flux = fluxDeTresorerie(deux.pieces.filter((p) => p.id.startsWith("S1-")));
      // Écart réel de la semaine 2 : +16 562 €, soit 43 % d'une semaine de CA de référence. Il ne mérite pas d'alerte.
      expect(Math.abs(flux.encaissements - flux.fournisseurs - flux.emprunt - flux.charges)).toBeGreaterThan((0.25 * initial.profil.chiffreAffaires) / 52);
      render(<TableauDeBord detail={{ partie: partie(2), etat: deux.etat, dernierRapport: { ...deux.rapports[1], alertes: [] }, historique: [], fluxTresorerie: flux }} />);
      expect(screen.getByText("Rien à signaler cette semaine.")).toBeInTheDocument();
    });

    it("ne dit pas « Rien à signaler » quand le détail de la trésorerie n'a pas pu être lu", () => {
      render(<TableauDeBord detail={{ ...detail, fluxTresorerie: null, fluxTresorerieIndisponible: true }} />);
      expect(screen.queryByText("Rien à signaler cette semaine.")).not.toBeInTheDocument();
      expect(screen.getByText(/détail de la trésorerie n'a pas pu être chargé/)).toBeInTheDocument();
    });
  });

  it("dit que la répartition des ventes par jour est un profil type, et n'imbrique pas de cartes dans les cartes", () => {
    const jouees = simulerSemaines(initial, 2);
    const { container } = render(<TableauDeBord detail={{ partie: partie(2), etat: jouees.etat, dernierRapport: jouees.rapports[1], historique: [] }} />);
    expect(screen.getByText(/profil habituel/)).toBeInTheDocument();
    expect(container.querySelectorAll("section .shadow-card")).toHaveLength(0);
  });

  it("montre les barres par jour la semaine du lundi de Pâques, qui s'écarte du profil", () => {
    const jouees = simulerSemaines(initial, 13);
    const paques = jouees.rapports[12];
    expect(paques.debut).toBe("2027-03-29");
    render(<TableauDeBord detail={{ partie: partie(13), etat: jouees.etat, dernierRapport: paques, historique: [] }} />);
    expect(screen.getByRole("list", { name: "Chiffre d'affaires par jour" })).toBeInTheDocument();
    expect(screen.getByText(/Lundi de Pâques/)).toBeInTheDocument();
  });

  it("signale un découvert en rouge et le dit dans les alertes", () => {
    const jouees = simulerSemaines(initial, 1);
    const rapport = { ...jouees.rapports[0], tresorerie: -5000, alertes: ["Découvert bancaire : la trésorerie est négative."] };
    render(<TableauDeBord detail={{ partie: partie(1), etat: jouees.etat, dernierRapport: rapport, historique: [] }} />);
    expect(screen.getByText("Découvert bancaire : la trésorerie est négative.")).toBeInTheDocument();
    expect(screen.getByText(/-50\s?€/)).toHaveClass("text-alert");
  });

  it("renvoie les libellés clés vers l'onglet Savoir quand on lui donne le rappel", async () => {
    const jouees = simulerSemaines(initial, 2);
    const detail: PartieDetail = { partie: partie(2), etat: jouees.etat, dernierRapport: jouees.rapports[1], historique: [] };
    const onComprendre = vi.fn();
    render(<TableauDeBord detail={detail} onComprendre={onComprendre} />);
    await userEvent.click(screen.getByRole("button", { name: "Comprendre : Marge brute globale" }));
    expect(onComprendre).toHaveBeenLastCalledWith("mbg");
    await userEvent.click(screen.getByRole("button", { name: "Comprendre : Taux de service" }));
    expect(onComprendre).toHaveBeenLastCalledWith("taux-de-service");
    await userEvent.click(screen.getByRole("button", { name: "Comprendre : Tiers payant" }));
    expect(onComprendre).toHaveBeenLastCalledWith("tiers-payant");
  });

  it("n'affiche aucun lien « Comprendre » sans rappel", () => {
    const jouees = simulerSemaines(initial, 2);
    render(<TableauDeBord detail={{ partie: partie(2), etat: jouees.etat, dernierRapport: jouees.rapports[1], historique: [] }} />);
    expect(screen.queryByRole("button", { name: /^Comprendre/ })).not.toBeInTheDocument();
  });
});
