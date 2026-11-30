import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PartieDetail } from "@/lib/officine/dto";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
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

describe("TableauDeBord", () => {
  it("présente la situation de départ avant la première semaine", () => {
    const detail: PartieDetail = { partie: partie(0), etat: initial, dernierRapport: null, historique: [] };
    render(<TableauDeBord detail={detail} />);
    expect(screen.getByRole("heading", { name: "Votre officine à la reprise" })).toBeInTheDocument();
    expect(screen.getByText("EBE de référence")).toBeInTheDocument();
    expect(screen.getByText("Mensualité")).toBeInTheDocument();
    expect(screen.getByText(/Aucune semaine n'a encore été jouée/)).toBeInTheDocument();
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
    for (const libelle of ["Chiffre d'affaires", "Marge brute globale", "Trésorerie", "Stock", "À encaisser (tiers payant)", "À payer (fournisseurs)"]) {
      expect(screen.getAllByText(libelle).length).toBeGreaterThan(0);
    }
    expect(screen.getByRole("list", { name: "Chiffre d'affaires par jour" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /^Évolution de la trésorerie\./ })).toBeInTheDocument();
  });

  it("annonce la réforme de la semaine du 20 janvier 2027", () => {
    const jouees = simulerSemaines(initial, 3);
    const detail: PartieDetail = { partie: partie(3), etat: jouees.etat, dernierRapport: jouees.rapports[2], historique: [] };
    render(<TableauDeBord detail={detail} />);
    expect(screen.getByRole("heading", { name: "Baisse du plancher de marge des grossistes-répartiteurs" })).toBeInTheDocument();
    expect(screen.getByText(/Réforme en vigueur/)).toBeInTheDocument();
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
    }));
    const detail: PartieDetail = { partie: partie(13), etat: jouees.etat, dernierRapport: jouees.rapports[12], historique };

    it("résume la période : les alertes et réformes des semaines sautées ne disparaissent plus", () => {
      render(<TableauDeBord detail={detail} periodeJouee={{ depuis: 0 }} />);
      expect(screen.getByRole("heading", { name: "Pendant ces 13 semaines" })).toBeInTheDocument();
      expect(screen.getByText("À retenir sur la période")).toBeInTheDocument();
      // La réforme du 20 janvier 2027 (semaine 3) n'est plus « perdue » après +13.
      expect(screen.getAllByText(/Réforme en vigueur/).length).toBeGreaterThan(0);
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
