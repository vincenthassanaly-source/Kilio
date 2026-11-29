import { describe, expect, it } from "vitest";
import { cotisationsTitulaire } from "./cotisations";

const DATE = "2027-02-01";
const PASS = 4806000; // 48 060 €

describe("maladie-maternité (taux progressif sur l'ensemble de l'assiette)", () => {
  it("retrouve les taux aux bornes du barème", () => {
    expect(cotisationsTitulaire(0.2 * PASS, DATE).maladie).toBe(0); // 20 % du PASS : 0 %
    expect(cotisationsTitulaire(0.6 * PASS, DATE).maladie).toBe(115344); // 4 %
    expect(cotisationsTitulaire(2 * PASS, DATE).maladie).toBe(740124); // 7,7 %
    expect(cotisationsTitulaire(3 * PASS, DATE).maladie).toBe(1225530); // 8,5 %
  });

  it("applique 6,5 % sur la fraction au-delà de 3 PASS", () => {
    expect(cotisationsTitulaire(4 * PASS, DATE).maladie).toBe(1225530 + 312390);
  });
});

describe("autres cotisations", () => {
  it("indemnités journalières : 0,30 %, assiette minimale de 40 % du PASS", () => {
    expect(cotisationsTitulaire(PASS, DATE).indemnitesJournalieres).toBe(14418);
    expect(cotisationsTitulaire(0, DATE).indemnitesJournalieres).toBe(5767);
  });

  it("allocations familiales : nulles jusqu'à 110 % du PASS, 3,10 % à partir de 140 %", () => {
    expect(cotisationsTitulaire(1.1 * PASS, DATE).allocationsFamiliales).toBe(0);
    expect(cotisationsTitulaire(1.4 * PASS, DATE).allocationsFamiliales).toBe(208580);
    expect(cotisationsTitulaire(2 * PASS, DATE).allocationsFamiliales).toBe(297972);
  });

  it("retraite de base : 8,73 % jusqu'au PASS et 1,87 % jusqu'à 5 PASS", () => {
    expect(cotisationsTitulaire(PASS, DATE).retraiteBase).toBe(509436);
  });

  it("retraite de base : cotisation minimale sur l'assiette de 5 409 €", () => {
    // 5 409 € × 8,73 % = 472,21 € + 5 409 € × 1,87 % = 101,15 € : 573,36 € (573 € dans le barème Urssaf)
    expect(cotisationsTitulaire(0, DATE).retraiteBase).toBe(57336);
  });

  it("retraite complémentaire : forfait par classe de revenu", () => {
    expect(cotisationsTitulaire(8000000, DATE).retraiteComplementaire).toBe(1056300);
    expect(cotisationsTitulaire(8536900, DATE).retraiteComplementaire).toBe(1056300); // 85 369 € : classe 3
    expect(cotisationsTitulaire(8537000, DATE).retraiteComplementaire).toBe(1201600); // classe 4
    expect(cotisationsTitulaire(30000000, DATE).retraiteComplementaire).toBe(2509300);
  });

  it("invalidité-décès, CSG/CRDS et formation professionnelle", () => {
    const c = cotisationsTitulaire(10000000, DATE);
    expect(c.invaliditeDeces).toBe(69600);
    expect(c.csgCrds).toBe(970000);
    expect(c.formationProfessionnelle).toBe(12000);
  });
});

describe("total", () => {
  it("vaut la somme des postes et croît avec le revenu", () => {
    let precedent = -1;
    for (const assiette of [0, 2000000, PASS, 7000000, 10000000, 20000000]) {
      const c = cotisationsTitulaire(assiette, DATE);
      const { total, ...parties } = c;
      expect(total).toBe(Object.values(parties).reduce((s, v) => s + v, 0));
      expect(total).toBeGreaterThan(precedent);
      precedent = total;
    }
  });

  it("traite un revenu négatif comme nul et refuse une valeur non finie", () => {
    expect(cotisationsTitulaire(-500000, DATE)).toEqual(cotisationsTitulaire(0, DATE));
    expect(() => cotisationsTitulaire(Number.NaN, DATE)).toThrow(RangeError);
  });
});
