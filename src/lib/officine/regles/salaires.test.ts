import { describe, expect, it } from "vitest";
import { COEFFICIENTS_REFERENCE, salaireMinimumMensuel, valeurDuPoint } from "./salaires";

describe("valeur du point", () => {
  it("passe de 5,215 € à 5,278 € le 17 avril 2026", () => {
    expect(valeurDuPoint("2026-04-16")).toBe(5.215);
    expect(valeurDuPoint("2026-04-17")).toBe(5.278);
    expect(valeurDuPoint("2027-06-01")).toBe(5.278);
  });
});

describe("salaireMinimumMensuel (grille 2026)", () => {
  it("retrouve les minimums publiés pour le coefficient d'entrée", () => {
    const date = "2026-06-01";
    expect(salaireMinimumMensuel(COEFFICIENTS_REFERENCE.preparateurDebutant, date)).toBe(200129); // 2 001,29 €
    expect(salaireMinimumMensuel(COEFFICIENTS_REFERENCE.adjointDebutant, date)).toBe(376242); // 3 762,42 €
    expect(salaireMinimumMensuel(COEFFICIENTS_REFERENCE.adjointApresUnAn, date)).toBe(400257); // 4 002,57 €
  });

  it("tient compte de la valeur du point à la date", () => {
    expect(salaireMinimumMensuel(250, "2026-04-16")).toBe(197740);
  });

  it("refuse un coefficient invalide", () => {
    expect(() => salaireMinimumMensuel(0, "2027-01-04")).toThrow(RangeError);
    expect(() => salaireMinimumMensuel(Number.NaN, "2027-01-04")).toThrow(RangeError);
  });
});
