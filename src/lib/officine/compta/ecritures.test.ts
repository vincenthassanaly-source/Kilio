import { describe, expect, it } from "vitest";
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

const DATE = "2027-02-01";
const base = (id: string) => ({ id, date: DATE });
const lignes = (piece: Piece | null) => piece!.lignes.map((l) => [l.compte, l.debit, l.credit]);

describe("ecritureVentes", () => {
  const entree = {
    ...base("VE-1"),
    lignes: [
      { compte: "7071", ht: 100000, categorieTva: "remboursable" },
      { compte: "7073", ht: 10000, categorieTva: "parapharmacie" },
      { compte: "7061", ht: 5000, categorieTva: "honoraires" },
    ],
    tiersPayantAmo: 60000,
    tiersPayantAmc: 20000,
  } as const;

  it("encaisse la part du patient et crée les créances de tiers payant, TVA incluse", () => {
    // TVA : 2 100 (2,1 %) + 2 000 (20 %) + 105 (2,1 %) = 4 205 ; TTC 119 205 ; patient 39 205.
    const piece = ecritureVentes(entree);
    expect(piece.journal).toBe("VE");
    expect(lignes(piece)).toEqual([
      ["512", 39205, 0],
      ["4111", 60000, 0],
      ["4112", 20000, 0],
      ["7071", 0, 100000],
      ["7073", 0, 10000],
      ["7061", 0, 5000],
      ["44571", 0, 4205],
    ]);
  });

  it("omet les lignes à zéro", () => {
    const piece = ecritureVentes({ ...entree, tiersPayantAmo: 119205, tiersPayantAmc: 0 });
    expect(piece.lignes.map((l) => l.compte)).not.toContain("512");
    expect(piece.lignes.map((l) => l.compte)).not.toContain("4112");
  });

  it("refuse un tiers payant supérieur au TTC", () => {
    expect(() => ecritureVentes({ ...entree, tiersPayantAmo: 119206 })).toThrow(RangeError);
  });
});

describe("ecritureAchats", () => {
  const entree = {
    ...base("AC-1"),
    lignes: [
      { compte: "6071", htBrut: 70000, remiseHt: 5000, categorieTva: "remboursable" },
      { compte: "6073", htBrut: 6000, remiseHt: 0, categorieTva: "parapharmacie" },
    ],
  } as const;

  it("porte l'achat brut, la remise obtenue, la TVA sur le net et la dette TTC", () => {
    // TVA : 65 000 × 2,1 % = 1 365 ; 6 000 × 20 % = 1 200. Dette : 66 365 + 7 200 = 73 565.
    expect(lignes(ecritureAchats(entree))).toEqual([
      ["6071", 70000, 0],
      ["6073", 6000, 0],
      ["609", 0, 5000],
      ["44566", 2565, 0],
      ["401", 0, 73565],
    ]);
  });

  it("refuse une remise supérieure à l'achat brut", () => {
    expect(() => ecritureAchats({ ...entree, lignes: [{ compte: "6071", htBrut: 100, remiseHt: 101, categorieTva: "remboursable" }] })).toThrow(RangeError);
  });
});

describe("ecritureCharge", () => {
  it("passe un loyer sans TVA directement en banque", () => {
    const piece = ecritureCharge({ ...base("L-1"), compte: "613", ht: 3000, categorieTva: null, reglement: "banque" });
    expect(piece.journal).toBe("BQ");
    expect(lignes(piece)).toEqual([["613", 3000, 0], ["512", 0, 3000]]);
  });

  it("ajoute la TVA déductible sur une charge à 20 % due à un fournisseur", () => {
    const piece = ecritureCharge({ ...base("H-1"), compte: "622", ht: 1000, categorieTva: "parapharmacie", reglement: "fournisseur" });
    expect(piece.journal).toBe("AC");
    expect(lignes(piece)).toEqual([["622", 1000, 0], ["44566", 200, 0], ["401", 0, 1200]]);
  });

  it("porte la TVA d'une immobilisation sur le compte dédié", () => {
    const piece = ecritureCharge({ ...base("I-1"), compte: "215", ht: 10000, categorieTva: "parapharmacie", reglement: "fournisseur" });
    expect(lignes(piece)).toEqual([["215", 10000, 0], ["44562", 2000, 0], ["401", 0, 12000]]);
  });

  it("refuse un compte inconnu", () => {
    expect(() => ecritureCharge({ ...base("X-1"), compte: "999", ht: 100, categorieTva: null, reglement: "banque" })).toThrow(/compte inconnu/);
  });
});

describe("ecritureReglement", () => {
  it("encaisse un tiers payant", () => {
    expect(lignes(ecritureReglement({ ...base("R-1"), compte: "4111", montant: 60000, sens: "encaissement" }))).toEqual([
      ["512", 60000, 0],
      ["4111", 0, 60000],
    ]);
  });

  it("règle un fournisseur", () => {
    expect(lignes(ecritureReglement({ ...base("R-2"), compte: "401", montant: 73565, sens: "decaissement" }))).toEqual([
      ["401", 73565, 0],
      ["512", 0, 73565],
    ]);
  });

  it("refuse un identifiant vide", () => {
    expect(() => ecritureReglement({ id: "", date: DATE, compte: "401", montant: 1, sens: "decaissement" })).toThrow(/identifiant/);
  });
});

describe("personnel", () => {
  it("paie : net à payer = brut − cotisations salariales ; organismes sociaux = salariales + patronales", () => {
    const piece = ecriturePaie({ ...base("P-1"), brut: 10000, chargesSalariales: 2000, chargesPatronales: 4000 });
    expect(piece.journal).toBe("PAIE");
    expect(lignes(piece)).toEqual([["641", 10000, 0], ["645", 4000, 0], ["421", 0, 8000], ["431", 0, 6000]]);
  });

  it("refuse des cotisations salariales supérieures au brut", () => {
    expect(() => ecriturePaie({ ...base("P-2"), brut: 100, chargesSalariales: 101, chargesPatronales: 0 })).toThrow(RangeError);
  });

  it("rémunération de l'exploitant : compte 644, cotisations personnelles en 646", () => {
    expect(lignes(ecritureRemunerationExploitant({ ...base("G-1"), remuneration: 3000, cotisations: 900 }))).toEqual([
      ["644", 3000, 0],
      ["646", 900, 0],
      ["421", 0, 3000],
      ["431", 0, 900],
    ]);
  });
});

describe("opérations de clôture", () => {
  it("variation de stock : baisse (charge) puis hausse (produit), rien si inchangé", () => {
    expect(lignes(ecritureVariationStock({ ...base("S-1"), stockInitial: 200000, stockFinal: 190000 }))).toEqual([
      ["6037", 10000, 0],
      ["37", 0, 10000],
    ]);
    expect(lignes(ecritureVariationStock({ ...base("S-2"), stockInitial: 190000, stockFinal: 195000 }))).toEqual([
      ["37", 5000, 0],
      ["6037", 0, 5000],
    ]);
    expect(ecritureVariationStock({ ...base("S-3"), stockInitial: 5, stockFinal: 5 })).toBeNull();
  });

  it("dotation aux amortissements", () => {
    expect(lignes(ecritureAmortissement({ ...base("A-1"), dotation: 1000, compteAmortissement: "2815" }))).toEqual([
      ["681", 1000, 0],
      ["2815", 0, 1000],
    ]);
  });

  it("échéance d'emprunt : capital, intérêts, prélèvement bancaire", () => {
    expect(lignes(ecritureEcheanceEmprunt({ ...base("E-1"), capital: 3000, interets: 500 }))).toEqual([
      ["164", 3000, 0],
      ["661", 500, 0],
      ["512", 0, 3500],
    ]);
  });

  it("liquidation de TVA : TVA à décaisser quand la collectée l'emporte", () => {
    const piece = ecritureLiquidationTva({ ...base("T-1"), collectee: 4205, deductibleBiensServices: 2565, deductibleImmobilisations: 0, creditAnterieur: 0 });
    expect(lignes(piece)).toEqual([["44571", 4205, 0], ["44566", 0, 2565], ["44551", 0, 1640]]);
  });

  it("liquidation de TVA : crédit à reporter quand la déductible l'emporte", () => {
    const piece = ecritureLiquidationTva({ ...base("T-2"), collectee: 1000, deductibleBiensServices: 1500, deductibleImmobilisations: 0, creditAnterieur: 0 });
    expect(lignes(piece)).toEqual([["44571", 1000, 0], ["44566", 0, 1500], ["44567", 500, 0]]);
  });

  it("impôt sur les sociétés", () => {
    expect(lignes(ecritureImpotSocietes({ ...base("I-1"), impot: 1740 }))).toEqual([["695", 1740, 0], ["444", 0, 1740]]);
  });

  it("clôture : solde les classes 6 et 7 et vire le bénéfice au compte 120", () => {
    const soldes = new Map([["7071", -100000], ["6071", 70000], ["512", 5000]]);
    expect(lignes(ecritureCloture({ ...base("C-1"), soldes }))).toEqual([
      ["7071", 100000, 0],
      ["6071", 0, 70000],
      ["120", 0, 30000],
    ]);
  });

  it("clôture : une perte est débitée au compte 120", () => {
    const soldes = new Map([["7071", -1000], ["6071", 3000]]);
    expect(lignes(ecritureCloture({ ...base("C-2"), soldes }))).toEqual([
      ["7071", 1000, 0],
      ["6071", 0, 3000],
      ["120", 2000, 0],
    ]);
  });

  it("clôture : rien à solder", () => {
    expect(ecritureCloture({ ...base("C-3"), soldes: new Map([["512", 5000]]) })).toBeNull();
    expect(ecritureCloture({ ...base("C-4"), soldes: new Map() })).toBeNull();
  });
});

describe("ecritureOuverture", () => {
  it("passe les soldes initiaux au débit (positifs) ou au crédit (négatifs), triés par compte", () => {
    const piece = ecritureOuverture({ ...base("AN-1"), soldes: { "207": 150000, "101": -100000, "164": -50000 } });
    expect(piece.journal).toBe("AN");
    expect(lignes(piece)).toEqual([["101", 0, 100000], ["164", 0, 50000], ["207", 150000, 0]]);
  });

  it("refuse une ouverture déséquilibrée", () => {
    expect(() => ecritureOuverture({ ...base("AN-2"), soldes: { "207": 1000, "101": -900 } })).toThrow(/déséquilibrée/);
  });
});

describe("aplatirEcritures", () => {
  it("produit une ligne de journal par ligne de pièce", () => {
    const piece = ecritureReglement({ ...base("R-1"), compte: "4111", montant: 100, sens: "encaissement", libelle: "Tiers payant" });
    expect(aplatirEcritures([piece])).toEqual([
      { date: DATE, journal: "BQ", piece: "R-1", libelle: "Tiers payant", compte: "512", debit: 100, credit: 0 },
      { date: DATE, journal: "BQ", piece: "R-1", libelle: "Tiers payant", compte: "4111", debit: 0, credit: 100 },
    ]);
  });
});
