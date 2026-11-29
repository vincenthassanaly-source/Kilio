// Un mois d'exploitation complet, de l'ouverture à la clôture, dont tous les
// chiffres sont calculés à la main : vérifie que générateurs, états et
// invariants s'accordent de bout en bout.

import { describe, expect, it } from "vitest";
import { impotSurLesSocietes } from "../regles/impots";
import {
  aplatirEcritures,
  ecritureAchats,
  ecritureAmortissement,
  ecritureCharge,
  ecritureCloture,
  ecritureEcheanceEmprunt,
  ecritureImpotSocietes,
  ecritureLiquidationTva,
  ecritureOuverture,
  ecriturePaie,
  ecritureReglement,
  ecritureRemunerationExploitant,
  ecritureVariationStock,
  ecritureVentes,
  type Piece,
} from "./ecritures";
import { bilan, compteDeResultat, ratiosSurCa, soldesParCompte, tresorerie } from "./etats";
import { verifierBilan, verifierPieces, verifierResultat } from "./invariants";

const DATE = "2027-02-01";
const JOUR_CLOTURE = "2027-12-31";

function exploitation(): Piece[] {
  const pieces: Piece[] = [];
  const ajouter = (piece: Piece | null) => {
    if (piece) pieces.push(piece);
  };
  const b = (id: string, date = DATE) => ({ id, date });

  // Ouverture : fonds 150 000, matériel 20 000, stock 200 000, banque 30 000 ;
  // capital 100 000, emprunt 250 000, fournisseurs 50 000 (en centimes : × 100).
  ajouter(
    ecritureOuverture({
      ...b("AN-1", "2027-01-04"),
      soldes: { "207": 150000, "215": 20000, "37": 200000, "512": 30000, "101": -100000, "164": -250000, "401": -50000 },
    }),
  );
  ajouter(
    ecritureVentes({
      ...b("VE-1"),
      lignes: [
        { compte: "7071", ht: 100000, categorieTva: "remboursable" },
        { compte: "7073", ht: 10000, categorieTva: "parapharmacie" },
        { compte: "7061", ht: 5000, categorieTva: "honoraires" },
      ],
      tiersPayantAmo: 60000,
      tiersPayantAmc: 20000,
    }),
  );
  ajouter(
    ecritureAchats({
      ...b("AC-1"),
      lignes: [
        { compte: "6071", htBrut: 70000, remiseHt: 5000, categorieTva: "remboursable" },
        { compte: "6073", htBrut: 6000, remiseHt: 0, categorieTva: "parapharmacie" },
      ],
    }),
  );
  ajouter(ecritureReglement({ ...b("R-AMO"), compte: "4111", montant: 60000, sens: "encaissement" }));
  ajouter(ecritureReglement({ ...b("R-AMC"), compte: "4112", montant: 20000, sens: "encaissement" }));
  ajouter(ecritureReglement({ ...b("R-FOU"), compte: "401", montant: 73565, sens: "decaissement" }));
  ajouter(ecritureCharge({ ...b("LOY"), compte: "613", ht: 3000, categorieTva: null, reglement: "banque" }));
  ajouter(ecriturePaie({ ...b("PAIE"), brut: 10000, chargesSalariales: 2000, chargesPatronales: 4000 }));
  ajouter(ecritureRemunerationExploitant({ ...b("GER"), remuneration: 3000, cotisations: 900 }));
  ajouter(ecritureReglement({ ...b("R-SAL"), compte: "421", montant: 11000, sens: "decaissement" }));
  ajouter(ecritureReglement({ ...b("R-COT"), compte: "431", montant: 6900, sens: "decaissement" }));
  ajouter(ecritureEcheanceEmprunt({ ...b("EMP"), capital: 3000, interets: 500 }));
  ajouter(ecritureAmortissement({ ...b("AMO"), dotation: 1000, compteAmortissement: "2815" }));
  ajouter(ecritureVariationStock({ ...b("STK"), stockInitial: 200000, stockFinal: 190000 }));

  const soldes = soldesParCompte(pieces);
  ajouter(
    ecritureLiquidationTva({
      ...b("TVA"),
      collectee: -(soldes.get("44571") ?? 0),
      deductibleBiensServices: soldes.get("44566") ?? 0,
      deductibleImmobilisations: soldes.get("44562") ?? 0,
      creditAnterieur: soldes.get("44567") ?? 0,
    }),
  );
  ajouter(ecritureReglement({ ...b("R-TVA"), compte: "44551", montant: 1640, sens: "decaissement" }));
  return pieces;
}

describe("un mois d'exploitation", () => {
  const pieces = exploitation();

  it("garde un journal cohérent, un bilan équilibré et un compte de résultat complet", () => {
    expect(verifierPieces(pieces)).toEqual([]);
    expect(verifierBilan(pieces)).toEqual([]);
    expect(verifierResultat(pieces)).toEqual([]);
    const lignes = aplatirEcritures(pieces);
    expect(lignes.reduce((s, l) => s + l.debit, 0)).toBe(lignes.reduce((s, l) => s + l.credit, 0));
  });

  it("calcule les soldes intermédiaires de gestion", () => {
    const cr = compteDeResultat(pieces);
    expect(cr).toMatchObject({
      ventes: 110000,
      honoraires: 5000,
      chiffreAffaires: 115000,
      coutAchatMarchandisesVendues: 81000, // 76 000 d'achats − 5 000 de remises + 10 000 de déstockage
      margeCommerciale: 29000,
      margeBruteGlobale: 34000,
      chargesExternes: 3000,
      valeurAjoutee: 31000,
      fraisPersonnel: 14000,
      cotisationsExploitant: 900,
      ebe: 16100,
      remunerationExploitant: 3000,
      dotationsAmortissements: 1000,
      resultatExploitation: 12100,
      resultatFinancier: -500,
      resultatAvantImpot: 11600,
    });
    expect(ratiosSurCa(cr).margeBruteGlobale).toBeCloseTo(34000 / 115000, 10);
  });

  it("solde la TVA : 4 205 collectés − 2 565 déductibles = 1 640 réglés", () => {
    const liquidation = pieces.find((p) => p.id === "TVA")!;
    expect(liquidation.lignes.map((l) => [l.compte, l.debit, l.credit])).toEqual([
      ["44571", 4205, 0],
      ["44566", 0, 2565],
      ["44551", 0, 1640],
    ]);
    const soldes = soldesParCompte(pieces);
    for (const compte of ["44571", "44566", "44551"]) expect(soldes.get(compte)).toBe(0);
  });

  it("encaisse le tiers payant et paie les fournisseurs, salaires et cotisations", () => {
    const soldes = soldesParCompte(pieces);
    for (const compte of ["4111", "4112", "421", "431"]) expect(soldes.get(compte), compte).toBe(0);
    expect(soldes.get("401")).toBe(-50000); // la dette d'ouverture reste due
  });
});

describe("de l'impôt à la clôture", () => {
  const pieces = exploitation();
  const resultatAvantImpot = compteDeResultat(pieces).resultatAvantImpot;
  const impot = impotSurLesSocietes(resultatAvantImpot, JOUR_CLOTURE);

  pieces.push(ecritureImpotSocietes({ id: "IS", date: JOUR_CLOTURE, impot }));
  pieces.push(ecritureReglement({ id: "R-IS", date: JOUR_CLOTURE, compte: "444", montant: impot, sens: "decaissement" }));

  it("applique l'IS au taux réduit : 11 600 × 15 % = 1 740", () => {
    expect(resultatAvantImpot).toBe(11600);
    expect(impot).toBe(1740);
    expect(compteDeResultat(pieces).resultatNet).toBe(9860);
  });

  it("retrouve une trésorerie de 478,60 € (47 860 centimes) après tous les flux", () => {
    expect(tresorerie(pieces)).toBe(47860);
  });

  it("équilibre le bilan avant la clôture, résultat en cours compris", () => {
    expect(verifierBilan(pieces)).toEqual([]);
    expect(bilan(pieces).totalActif).toBe(406860);
  });

  it("solde les comptes de gestion à la clôture et vire le résultat au compte 120", () => {
    const cloture = ecritureCloture({ id: "CLO", date: JOUR_CLOTURE, soldes: soldesParCompte(pieces) });
    expect(cloture).not.toBeNull();
    const apres = [...pieces, cloture!];

    const soldes = soldesParCompte(apres);
    for (const [compte, solde] of soldes) if (/^[67]/.test(compte)) expect(solde, compte).toBe(0);
    expect(soldes.get("120")).toBe(-9860); // bénéfice : solde créditeur
    expect(compteDeResultat(apres).resultatNet).toBe(0);

    expect(verifierPieces(apres)).toEqual([]);
    expect(verifierBilan(apres)).toEqual([]);

    const b = bilan(apres);
    expect(b.actif.map((l) => [l.poste, l.montant])).toEqual([
      ["fonds_commercial", 150000],
      ["immobilisations_corporelles", 19000], // 20 000 − 1 000 d'amortissement
      ["stocks", 190000],
      ["disponibilites", 47860],
    ]);
    expect(b.passif.map((l) => [l.poste, l.montant])).toEqual([
      ["capital", 100000],
      ["resultat", 9860],
      ["emprunts", 247000],
      ["fournisseurs", 50000],
    ]);
    expect(b.totalActif).toBe(406860);
    expect(b.totalPassif).toBe(406860);
  });
});
