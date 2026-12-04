import { describe, expect, it } from "vitest";
import type { Piece } from "../compta/ecritures";
import { estPieceDeCloture } from "../compta/exercices";
import { genererOfficine } from "../scenarios/reprise";
import { creerEtatInitial, validerDecisions } from "./etat";
import {
  accepter,
  alertePalierPerdu,
  bilanAnnuel,
  engagementTenu,
  LABORATOIRES,
  prochaineNegociation,
  proposer,
  REMISE_PLANCHER,
  remiseApresSanction,
  remiseMoyenne,
  TOLERANCE_ENGAGEMENT,
} from "./fournisseurs";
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
    const { alertes } = bilanAnnuel(copie, DATE);
    expect(alertes.some((a) => a.includes("Palier perdu chez Générika Santé"))).toBe(true);
    expect(copie.fournisseurs.generika.relation).toBe(avant.relation - 15);
    // Remise de la part tenue (20 %) moins 3 points, jamais sous le plancher ; la sanction est mémorisée pour l'interface.
    const attendue = remiseApresSanction("generika", avant.relation, avant.remise, 0.2, DATE);
    expect(copie.fournisseurs.generika.remise).toBe(attendue);
    expect(attendue).toBeLessThan(avant.remise - 0.03);
    expect(attendue).toBeGreaterThanOrEqual(REMISE_PLANCHER);
    expect(copie.fournisseurs.generika.sanction).toEqual({ semaine: e.semaine, remiseAvant: avant.remise, remiseApres: attendue, regularisation: 0 });
  });

  it("récompense un engagement tenu", () => {
    const e = accepter(etat, proposer(etat, "generika", 0.5, DATE));
    const copie = structuredClone(e);
    copie.decisions.partDirectGeneriques = 0.9;
    expect(bilanAnnuel(copie, DATE).alertes).toEqual([]);
    expect(copie.fournisseurs.generika.relation).toBe(e.fournisseurs.generika.relation + 5);
  });

  // Règle tranchée par le propriétaire (lot 13) : avec 50 % d'achat direct, promettre 100 % aux trois laboratoires
  // rapportait plus que de promettre honnêtement 60 % (le maximum tenable), même après la sanction
  // (35,2 % pendant l'année puis 32,2 % après le bilan, contre 32,0 %). Sur-promettre ne doit plus rien rapporter.
  describe("sur-promettre ne rapporte plus plus que l'honnêteté", () => {
    const depart = { ...etat, decisions: { ...etat.decisions, partDirectGeneriques: 0.5 } };
    const signer = (engagement: number) => LABORATOIRES.reduce((e, l) => accepter(e, proposer(e, l.id, engagement, DATE)), depart);
    const honnete = signer(0.6);
    const surPromesse = signer(1);
    /** Remises obtenues nettes des régularisations (compte 609, crédit − débit), hors clôture qui solde le compte. */
    const lignes609 = (pieces: Piece[]) =>
      pieces.filter((p) => !estPieceDeCloture(p)).flatMap((p) => p.lignes).filter((l) => l.compte === "609");
    const remisesNettes = (pieces: Piece[]) => lignes609(pieces).reduce((s, l) => s + l.credit - l.debit, 0);

    it("la signature donne toujours plus de remise à la sur-promesse (le laboratoire croit la promesse)", () => {
      expect(remiseMoyenne(depart.fournisseurs)).toBeCloseTo(0.28, 3);
      expect(remiseMoyenne(honnete.fournisseurs)).toBeCloseTo(0.32, 3);
      expect(remiseMoyenne(surPromesse.fournisseurs)).toBeCloseTo(0.3518, 3);
    });

    it("après le bilan : remise de la part tenue moins 3 points, sous la promesse honnête", () => {
      const apresHonnete = structuredClone(honnete);
      const apresSanction = structuredClone(surPromesse);
      expect(bilanAnnuel(apresHonnete, DATE).alertes).toEqual([]);
      expect(bilanAnnuel(apresSanction, DATE).alertes).toHaveLength(3);
      // 32,2 % avec l'ancienne règle (remise − 3 points) ; désormais 27,7 %, contre 32,0 % pour la promesse tenue.
      expect(remiseMoyenne(apresSanction.fournisseurs)).toBeCloseTo(0.277, 3);
      expect(remiseMoyenne(apresSanction.fournisseurs)).toBeLessThan(remiseMoyenne(apresHonnete.fournisseurs) - 0.03);
      expect(apresSanction.fournisseurs.generika.relation).toBe(38);
      expect(apresHonnete.fournisseurs.generika.relation).toBe(58);
      // Le nouvel accord porte sur la part réellement tenue.
      expect(apresSanction.fournisseurs.generika.engagement).toBe(0.5);
    });

    it("sur une année jouée, puis deux, la sur-promesse rapporte moins de remises nettes que la promesse honnête", () => {
      const unAnHonnete = simulerSemaines(honnete, 52);
      const unAnSurPromesse = simulerSemaines(surPromesse, 52);
      // Le trop-perçu de l'année (remise accordée au-delà de celle de la part tenue) est régularisé au bilan.
      expect(unAnSurPromesse.rapports[51].alertes.some((a) => a.startsWith("Régularisation"))).toBe(true);
      expect(remisesNettes(unAnSurPromesse.pieces)).toBeLessThan(remisesNettes(unAnHonnete.pieces));

      const deuxAnsHonnete = simulerSemaines(honnete, 104);
      const deuxAnsSurPromesse = simulerSemaines(surPromesse, 104);
      expect(remisesNettes(deuxAnsSurPromesse.pieces)).toBeLessThan(remisesNettes(deuxAnsHonnete.pieces));
      // Écart chiffré sur deux ans : au moins 3 % des remises de la promesse honnête.
      expect(remisesNettes(deuxAnsSurPromesse.pieces)).toBeLessThan(0.97 * remisesNettes(deuxAnsHonnete.pieces));
    });

    it("tenir sa promesse toute l'année ne déclenche aucune régularisation", () => {
      const jeu = simulerSemaines(honnete, 52);
      expect(lignes609(jeu.pieces).some((l) => l.debit > 0)).toBe(false);
    });

    it("relever la part d'achat direct la dernière semaine ne suffit plus : l'écart de l'année est régularisé", () => {
      const moitie = simulerSemaines(surPromesse, 51);
      const rattrape = { ...moitie.etat, decisions: { ...moitie.etat.decisions, partDirectGeneriques: 1 } };
      const bilan = simulerSemaines(rattrape, 1);
      expect(bilan.rapports[0].alertes.some((a) => a.startsWith("Régularisation"))).toBe(true);
      expect(bilan.rapports[0].alertes.some((a) => a.includes("Palier perdu"))).toBe(false);
    });
  });

  it("engagementTenu : tenu jusqu'à 10 points d'écart inclus, partout (arrondis flottants compris)", () => {
    for (const [part, promesse] of [[0.3, 0.4], [0.45, 0.55], [0.7, 0.8], [0.5, 0.6], [0, 0.1], [0.9, 1]]) {
      expect(engagementTenu(part, promesse), `${part} / ${promesse}`).toBe(true);
      const e = accepter(etat, proposer(etat, "generika", promesse, DATE));
      const copie = structuredClone(e);
      copie.decisions.partDirectGeneriques = part;
      expect(bilanAnnuel(copie, DATE).alertes, `${part} / ${promesse}`).toEqual([]);
    }
    // Juste au-delà : un centième de point de trop suffit.
    for (const [part, promesse] of [[0.2999, 0.4], [0.3, 0.4001], [0.4499, 0.55], [0.6999, 0.8], [0.4999, 0.6]]) {
      expect(engagementTenu(part, promesse), `${part} / ${promesse}`).toBe(false);
      const e = accepter(etat, proposer(etat, "generika", promesse, DATE));
      const copie = structuredClone(e);
      copie.decisions.partDirectGeneriques = part;
      expect(bilanAnnuel(copie, DATE).alertes, `${part} / ${promesse}`).toHaveLength(1);
    }
    expect(engagementTenu(0.2, 0.25)).toBe(true);
    expect(engagementTenu(0.8, 0.6)).toBe(true);
    expect(TOLERANCE_ENGAGEMENT).toBe(0.1);
  });

  it("l'alerte de palier perdu commence par le préfixe que l'onglet Labos reconnaît", () => {
    const e = accepter(etat, proposer(etat, "pharmedis", 0.9, DATE));
    const copie = structuredClone(e);
    copie.decisions.partDirectGeneriques = 0.2;
    const [alerte] = bilanAnnuel(copie, DATE).alertes;
    expect(alerte.startsWith(alertePalierPerdu("Pharmédis Labs"))).toBe(true);
  });

  it("se déclenche à la dernière semaine de l'année dans la boucle", () => {
    const e = accepter(etat, proposer(etat, "generika", 0.95, DATE));
    const jouee = simulerSemaines({ ...e, decisions: { ...e.decisions, partDirectGeneriques: 0.1 } }, 52);
    expect(jouee.rapports[51].alertes.some((a) => a.includes("Palier perdu"))).toBe(true);
    expect(jouee.rapports[50].alertes.some((a) => a.includes("Palier perdu"))).toBe(false);
  });
});

describe("après la sanction (relecture du lot 13)", () => {
  const sanctionner = (partTenue: number, remise?: number) => {
    const e = accepter(etat, proposer(etat, "generika", 1, DATE));
    const copie = structuredClone(e);
    if (remise !== undefined) copie.fournisseurs.generika.remise = remise;
    copie.decisions.partDirectGeneriques = partTenue;
    copie.semaine = 51;
    const { alertes } = bilanAnnuel(copie, DATE);
    copie.semaine = 52;
    return { copie, alertes };
  };

  it("bloque la renégociation 13 semaines après le bilan : les 3 points de pénalité ne s'effacent pas aussitôt", () => {
    const { copie } = sanctionner(0.5);
    expect(prochaineNegociation(copie, "generika")).toBe(52 + 13);
    expect(() => accepter(copie, proposer(copie, "generika", 0.6, DATE))).toThrow(RangeError);
    expect(prochaineNegociation({ ...copie, semaine: 65 }, "generika")).toBeNull();
    // Les autres laboratoires, non sanctionnés, restent libres.
    expect(prochaineNegociation(copie, "biopharm")).toBeNull();
  });

  it("l'alerte dit la remise réellement obtenue, sans promettre « moins 3 points » au plancher", () => {
    const [palier] = sanctionner(0, 0.21).alertes;
    expect(palier).toMatch(/de 21,0 % à 20,0 %/);
    expect(palier).toMatch(/plancher/);
    expect(palier).not.toMatch(/moins 3 points/);
  });

  it("l'alerte explique la remise de la part tenue quand elle s'applique", () => {
    const { copie, alertes } = sanctionner(0.5);
    expect(alertes[0]).toContain(`à ${(copie.fournisseurs.generika.remise * 100).toFixed(1).replace(".", ",")} %`);
    expect(alertes[0]).toMatch(/remise de ta part tenue \(\d+,\d %\), moins 3 points/);
  });

  it("l'alerte de régularisation dit quelles semaines comptent : plus de 10 points sous la promesse", () => {
    const copie = structuredClone(accepter(etat, proposer(etat, "generika", 1, DATE)));
    copie.fournisseurs.generika.tropPercu = 12345;
    copie.decisions.partDirectGeneriques = 1;
    const { alertes } = bilanAnnuel(copie, DATE);
    expect(alertes.find((a) => a.startsWith("Régularisation"))).toMatch(/plus de 10 points sous ta promesse/);
  });

  it("propose au tutoiement", () => {
    for (const engagement of [0, 0.9]) {
      expect(proposer(etat, "biopharm", engagement, DATE).texte).not.toMatch(/\bvotre\b|\bvos\b/);
    }
  });
});
