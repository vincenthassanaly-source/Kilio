import { describe, expect, it } from "vitest";
import { creerEtatInitial, type EtatOfficine } from "../moteur/etat";
import { simulerSemaines, type RapportSemaine } from "../moteur/semaine";
import { genererOfficine } from "../scenarios/reprise";
import { alerteDejaDite, prioriteDeLaSemaine } from "./priorite";

const initial = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" }));
const jouees = simulerSemaines(initial, 4);
const calme = { ...jouees.rapports[3], tresorerie: 5_000_000, joursDeStock: 48, alertes: [] };
const situation = (rapport: Partial<RapportSemaine> = {}, etat: Partial<EtatOfficine> = {}) => ({
  dernierRapport: { ...calme, ...rapport },
  etat: { ...jouees.etat, ...etat, decisions: { ...jouees.etat.decisions, remiseGeneriques: 0.35, ...etat.decisions } },
});

describe("prioriteDeLaSemaine", () => {
  it("avant la première semaine, envoie vers les choix", () => {
    expect(prioriteDeLaSemaine({ dernierRapport: null, etat: initial })).toMatchObject({ ton: "calme", action: { vers: "leviers" } });
  });

  it("dit qu'il n'y a rien d'urgent quand c'est le cas, avec quand même un pas à faire", () => {
    expect(prioriteDeLaSemaine(situation())).toMatchObject({ ton: "calme", titre: "Rien d'urgent", action: { vers: "leviers" } });
  });

  it("met le découvert avant tout le reste, en alerte", () => {
    const s = situation({ tresorerie: -1, joursDeStock: 20, alertes: ["Découvert bancaire : la trésorerie est négative.", "Stock bas : des ventes sont perdues."] });
    expect(prioriteDeLaSemaine(s)).toMatchObject({ ton: "alerte", action: { vers: "joursStockCible" } });
    expect(alerteDejaDite(s, "Découvert bancaire : la trésorerie est négative.")).toBe(true);
    // L'autre alerte n'est pas dite par la priorité : l'écran la garde.
    expect(alerteDejaDite(s, "Stock bas : des ventes sont perdues.")).toBe(false);
  });

  it("ne conseille pas de relever une cible de stock déjà relevée", () => {
    const alertes = ["Stock bas : des ventes sont perdues."];
    const avec = (joursStockCible: number) => prioriteDeLaSemaine(situation({ joursDeStock: 25, alertes }, { decisions: { ...initial.decisions, joursStockCible } }));
    expect(avec(30).action.libelle).toBe("Relever le stock visé");
    expect(avec(50).action.libelle).toBe("Revoir le stock visé");
    expect(avec(50).phrase).toContain("Tu vises déjà 50 jours");
  });

  it("signale une promesse intenable et mène à la part d'achat direct", () => {
    const fournisseurs = { ...jouees.etat.fournisseurs, pharmedis: { ...jouees.etat.fournisseurs.pharmedis, engagement: 0.6 } };
    const p = prioriteDeLaSemaine(situation({}, { fournisseurs, decisions: { ...initial.decisions, partDirectGeneriques: 0.3, remiseGeneriques: 0.35 } }));
    expect(p).toMatchObject({ ton: "attention", action: { vers: "partDirectGeneriques" } });
    expect(p.phrase).toContain("Pharmédis Labs");
  });
});
