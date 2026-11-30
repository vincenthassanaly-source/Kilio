import { describe, expect, it } from "vitest";
import { genererOfficine } from "../scenarios/reprise";
import { creerEtatInitial, validerDecisions } from "./etat";
import { accepter, bilanAnnuel, LABORATOIRES, prochaineNegociation, proposer, remiseMoyenne } from "./fournisseurs";
import { simulerSemaines } from "./semaine";

const etat = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 11, dateOuverture: "2027-01-04" }));
const DATE = "2027-02-01";

describe("laboratoires", () => {
  it("se partagent exactement les achats directs", () => {
    expect(LABORATOIRES.reduce((s, l) => s + l.part, 0)).toBeCloseTo(1, 10);
  });

  it("démarrent à la remise par défaut de la partie, remise moyenne comprise", () => {
    expect(remiseMoyenne(etat.fournisseurs)).toBeCloseTo(etat.decisions.remiseGeneriques, 10);
  });
});

describe("proposer", () => {
  it("est déterministe : même état, même engagement, même proposition", () => {
    expect(proposer(etat, "pharmedis", 0.6, DATE)).toEqual(proposer(etat, "pharmedis", 0.6, DATE));
  });

  it("donne plus de remise pour un engagement plus fort", () => {
    const faible = proposer(etat, "generika", 0.1, DATE).remiseProposee;
    const fort = proposer(etat, "generika", 0.9, DATE).remiseProposee;
    expect(fort).toBeGreaterThan(faible);
  });

  it("ne dépasse jamais le plafond légal de 40 % et le signale", () => {
    const sommet = { ...etat, fournisseurs: { ...etat.fournisseurs, biopharm: { ...etat.fournisseurs.biopharm, relation: 100 } } };
    const p = proposer(sommet, "biopharm", 1, DATE);
    expect(p.remiseProposee).toBeLessThanOrEqual(0.4);
    expect(p.plafondLegal).toBe(0.4);
    if (p.plafonne) expect(p.texte).toContain("plafonne");
  });

  it("le laboratoire le plus ferme cède moins que le plus souple, à engagement égal", () => {
    const ferme = proposer(etat, "generika", 0.5, DATE).remiseProposee;
    const souple = proposer(etat, "biopharm", 0.5, DATE).remiseProposee;
    expect(souple).toBeGreaterThan(ferme);
  });

  it("refuse un laboratoire inconnu ou un engagement hors limites", () => {
    expect(() => proposer(etat, "inconnu", 0.5, DATE)).toThrow(RangeError);
    expect(() => proposer(etat, "generika", 1.2, DATE)).toThrow(RangeError);
    expect(() => proposer(etat, "generika", Number.NaN, DATE)).toThrow(RangeError);
  });
});

describe("accepter", () => {
  it("applique la remise, renforce la relation et met à jour la remise moyenne", () => {
    const p = proposer(etat, "biopharm", 0.9, DATE);
    const apres = accepter(etat, p);
    expect(apres.fournisseurs.biopharm.remise).toBe(p.remiseProposee);
    expect(apres.fournisseurs.biopharm.relation).toBe(53);
    expect(apres.fournisseurs.biopharm.engagement).toBe(0.9);
    expect(apres.decisions.remiseGeneriques).toBeCloseTo(remiseMoyenne(apres.fournisseurs), 10);
    expect(etat.fournisseurs.biopharm.derniereNegociation).toBeNull();
  });

  it("impose un délai de 13 semaines avant de renégocier avec le même laboratoire", () => {
    const apres = accepter(etat, proposer(etat, "pharmedis", 0.5, DATE));
    expect(prochaineNegociation(apres, "pharmedis")).toBe(13);
    expect(() => accepter(apres, proposer(apres, "pharmedis", 0.5, DATE))).toThrow(RangeError);
    expect(prochaineNegociation(apres, "generika")).toBeNull();
  });

  it("une meilleure remise améliore la marge sur une demi-année", () => {
    const avant = simulerSemaines(etat, 26);
    const meilleur = { ...etat, decisions: validerDecisions(etat.decisions, { remiseGeneriques: etat.decisions.remiseGeneriques + 0.08 }) };
    const apres = simulerSemaines(meilleur, 26);
    const marge = (rapports: typeof avant.rapports) => rapports.reduce((s, r) => s + r.margeBruteGlobale, 0);
    expect(marge(apres.rapports)).toBeGreaterThan(marge(avant.rapports));
  });
});

describe("bilanAnnuel", () => {
  it("fait perdre le palier quand l'engagement n'est pas tenu", () => {
    const e = accepter(etat, proposer(etat, "generika", 0.9, DATE));
    const avant = e.fournisseurs.generika;
    const copie = structuredClone(e);
    copie.decisions.partDirectGeneriques = 0.2;
    const alertes = bilanAnnuel(copie);
    expect(alertes.some((a) => a.includes("Palier perdu chez Générika Santé"))).toBe(true);
    expect(copie.fournisseurs.generika.relation).toBe(avant.relation - 15);
    expect(copie.fournisseurs.generika.remise).toBeCloseTo(avant.remise - 0.03, 10);
  });

  it("récompense un engagement tenu", () => {
    const e = accepter(etat, proposer(etat, "generika", 0.5, DATE));
    const copie = structuredClone(e);
    copie.decisions.partDirectGeneriques = 0.9;
    expect(bilanAnnuel(copie)).toEqual([]);
    expect(copie.fournisseurs.generika.relation).toBe(e.fournisseurs.generika.relation + 5);
  });

  it("se déclenche à la dernière semaine de l'année dans la boucle", () => {
    const e = accepter(etat, proposer(etat, "generika", 0.95, DATE));
    const jouee = simulerSemaines({ ...e, decisions: { ...e.decisions, partDirectGeneriques: 0.1 } }, 52);
    expect(jouee.rapports[51].alertes.some((a) => a.includes("Palier perdu"))).toBe(true);
    expect(jouee.rapports[50].alertes.some((a) => a.includes("Palier perdu"))).toBe(false);
  });
});
