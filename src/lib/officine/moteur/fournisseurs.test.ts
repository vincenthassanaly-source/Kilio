import { describe, expect, it } from "vitest";
import { genererOfficine } from "../scenarios/reprise";
import { creerEtatInitial, validerDecisions } from "./etat";
import { accepter, alertePalierPerdu, bilanAnnuel, engagementTenu, LABORATOIRES, prochaineNegociation, proposer, remiseMoyenne } from "./fournisseurs";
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

  // RÈGLE DE JEU À TRANCHER (critique n° 2, lot 9) : ce test DÉCRIT la règle actuelle sans la corriger.
  // Avec 50 % d'achat direct, promettre 100 % aux trois laboratoires puis encaisser la sanction rapporte
  // plus que de promettre honnêtement 60 % (le maximum tenable) : sur-promettre est rentable.
  it("documente le cas rentable : promettre 100 % pour 50 % tenus bat la promesse honnête, même après la sanction", () => {
    const depart = { ...etat, decisions: { ...etat.decisions, partDirectGeneriques: 0.5 } };
    const signer = (engagement: number) => LABORATOIRES.reduce((e, l) => accepter(e, proposer(e, l.id, engagement, DATE)), depart);
    const honnete = signer(0.6);
    const surPromesse = signer(1);

    // Pendant l'année : 35,2 % de remise moyenne contre 32,0 % pour la promesse tenable (28,0 % au départ).
    expect(remiseMoyenne(depart.fournisseurs)).toBeCloseTo(0.28, 3);
    expect(remiseMoyenne(honnete.fournisseurs)).toBeCloseTo(0.32, 3);
    expect(remiseMoyenne(surPromesse.fournisseurs)).toBeCloseTo(0.3518, 3);

    const apresHonnete = structuredClone(honnete);
    const apresSanction = structuredClone(surPromesse);
    expect(bilanAnnuel(apresHonnete)).toEqual([]);
    expect(bilanAnnuel(apresSanction)).toHaveLength(3);

    // Après le bilan : la sanction (−3 points) laisse 32,2 %, encore au-dessus des 32,0 % de la promesse tenue.
    expect(remiseMoyenne(apresSanction.fournisseurs)).toBeCloseTo(0.3218, 3);
    expect(remiseMoyenne(apresSanction.fournisseurs)).toBeGreaterThan(remiseMoyenne(apresHonnete.fournisseurs));
    // Seul coût durable : la relation (38 contre 58), qui pèse sur les négociations suivantes.
    expect(apresSanction.fournisseurs.generika.relation).toBe(38);
    expect(apresHonnete.fournisseurs.generika.relation).toBe(58);
  });

  it("engagementTenu est le test du bilan, arrondis flottants compris (10 points pile : sanctionné)", () => {
    for (const [part, promesse] of [[0.3, 0.4], [0.45, 0.55], [0.7, 0.8]]) {
      expect(engagementTenu(part, promesse)).toBe(false);
      const e = accepter(etat, proposer(etat, "generika", promesse, DATE));
      const copie = structuredClone(e);
      copie.decisions.partDirectGeneriques = part;
      expect(bilanAnnuel(copie)).toHaveLength(1);
    }
    expect(engagementTenu(0.5, 0.6)).toBe(true);
    expect(engagementTenu(0.2, 0.25)).toBe(true);
  });

  it("l'alerte de palier perdu commence par le préfixe que l'onglet Labos reconnaît", () => {
    const e = accepter(etat, proposer(etat, "pharmedis", 0.9, DATE));
    const copie = structuredClone(e);
    copie.decisions.partDirectGeneriques = 0.2;
    const [alerte] = bilanAnnuel(copie);
    expect(alerte.startsWith(alertePalierPerdu("Pharmédis Labs"))).toBe(true);
  });

  it("se déclenche à la dernière semaine de l'année dans la boucle", () => {
    const e = accepter(etat, proposer(etat, "generika", 0.95, DATE));
    const jouee = simulerSemaines({ ...e, decisions: { ...e.decisions, partDirectGeneriques: 0.1 } }, 52);
    expect(jouee.rapports[51].alertes.some((a) => a.includes("Palier perdu"))).toBe(true);
    expect(jouee.rapports[50].alertes.some((a) => a.includes("Palier perdu"))).toBe(false);
  });
});
