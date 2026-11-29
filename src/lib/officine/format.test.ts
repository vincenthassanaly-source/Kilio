import { describe, expect, it } from "vitest";
import { dateCourte, dateLongue, euros, eurosEntiers, pourcentage, periodeDeJeu } from "./format";

const normaliser = (texte: string) => texte.replace(/\s/g, " ");

describe("euros", () => {
  it("formate des centimes en euros à la française", () => {
    expect(normaliser(euros(123456))).toBe("1 234,56 €");
    expect(normaliser(eurosEntiers(123456))).toBe("1 235 €");
    expect(normaliser(eurosEntiers(-250000))).toBe("-2 500 €");
  });
});

describe("pourcentage", () => {
  it("affiche une part en pourcentage avec la virgule", () => {
    expect(pourcentage(0.2834)).toBe("28,3 %");
    expect(pourcentage(0.5, 0)).toBe("50 %");
    expect(pourcentage(0.0123, 2)).toBe("1,23 %");
  });
});

describe("dates", () => {
  it("écrit les dates en français, sans décalage de fuseau", () => {
    expect(dateCourte("2027-01-04")).toBe("4 janv.");
    expect(dateLongue("2027-01-04")).toBe("lundi 4 janvier 2027");
    expect(dateLongue("2027-12-31")).toBe("vendredi 31 décembre 2027");
  });
});

describe("periodeDeJeu", () => {
  it("compte les années de 52 semaines", () => {
    expect(periodeDeJeu(0)).toBe("Année 1 · semaine 0");
    expect(periodeDeJeu(12)).toBe("Année 1 · semaine 12");
    expect(periodeDeJeu(52)).toBe("Année 2 · semaine 0");
    expect(periodeDeJeu(130)).toBe("Année 3 · semaine 26");
  });
});
