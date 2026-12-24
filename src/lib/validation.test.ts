import { describe, expect, it } from "vitest";
import { erreurLongueur, estCouleurHexOuVide, plageDatesValide, premiereErreur } from "./validation";

describe("erreurLongueur", () => {
  it("accepte jusqu'au plafond et refuse au-delà", () => {
    expect(erreurLongueur("a".repeat(500), "Le titre")).toBeNull();
    expect(erreurLongueur("a".repeat(501), "Le titre")).toBe("Le titre : texte trop long (500 caractères au plus).");
  });

  it("premiereErreur garde la première erreur, ou null", () => {
    expect(premiereErreur(null, "un", "deux")).toBe("un");
    expect(premiereErreur(null, null)).toBeNull();
  });
});

describe("estCouleurHexOuVide", () => {
  it("n'accepte que l'hexadécimal ou le vide", () => {
    for (const c of ["", "#00794d", "#FFF"]) expect(estCouleurHexOuVide(c)).toBe(true);
    for (const c of ["red", "url(https://ailleurs.test/x)", "#00794d;background:red", "#12"]) expect(estCouleurHexOuVide(c)).toBe(false);
  });
});

describe("plageDatesValide", () => {
  it("accepte les plages des écrans", () => {
    expect(plageDatesValide("2026-12-24", "2026-12-24")).toBe(true);
    expect(plageDatesValide("2026-11-24", "2027-03-24")).toBe(true);
  });

  it("refuse une plage démesurée, une date mal formée ou un autre type", () => {
    expect(plageDatesValide("0001-01-01", "9999-12-31")).toBe(false);
    expect(plageDatesValide("2026-13-45", "2026-12-24")).toBe(false);
    expect(plageDatesValide("hier", "2026-12-24")).toBe(false);
    expect(plageDatesValide(null, {})).toBe(false);
  });
});
