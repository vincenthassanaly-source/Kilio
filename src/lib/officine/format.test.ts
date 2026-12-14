import { describe, expect, it } from "vitest";
import { dateCourte, dateLongue, erreurGraine, euros, insecables, eurosEntiers, MESSAGE_GRAINE, pourcentage, periodeDeJeu, retourVers, resumeTypologie, valeurGraine } from "./format";
import { TYPOLOGIES } from "./scenarios/typologies";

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

describe("retourVers", () => {
  it("nomme le début de la partie au lieu de « semaine 0 »", () => {
    expect(retourVers(0, true)).toBe("au début de la partie");
    expect(retourVers(6)).toBe("à Année 1 · semaine 6");
    expect(retourVers(6, true)).toBe("à « Année 1 · semaine 6 »");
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

describe("resumeTypologie", () => {
  it("donne le CA moyen et le loyer relatif, sans le zonage CGP", () => {
    // Le loyer relatif est une hypothèse de modélisation (non publiée par CGP) : il est dit comme tel.
    expect(normaliser(resumeTypologie(TYPOLOGIES.urbain))).toBe("CA moyen 2,2 M€ par an · loyer +10 % (estimation)");
    expect(normaliser(resumeTypologie(TYPOLOGIES.rural))).toBe("CA moyen 2,3 M€ par an · loyer −15 % (estimation)");
    expect(normaliser(resumeTypologie(TYPOLOGIES.petite_ville))).toBe("CA moyen 2,8 M€ par an · loyer moyen (estimation)");
    expect(normaliser(resumeTypologie(TYPOLOGIES.centre_commercial))).toBe("CA moyen 3,9 M€ par an · loyer +40 % (estimation)");
  });
});

describe("erreurGraine", () => {
  it("accepte le vide et les entiers de 0 à 2 147 483 647", () => {
    expect(erreurGraine("")).toBeNull();
    expect(erreurGraine("0")).toBeNull();
    expect(erreurGraine("2147483647")).toBeNull();
    expect(erreurGraine("12 345")).toBeNull();
    expect(valeurGraine("12 345")).toBe(12345);
    expect(valeurGraine("  ")).toBeUndefined();
  });
  it("refuse au-delà avec un message juste (la valeur est bien positive)", () => {
    expect(erreurGraine("2147483648")).toBe(MESSAGE_GRAINE);
    expect(erreurGraine("99999999999")).toBe(MESSAGE_GRAINE);
    expect(erreurGraine("12 345 678 901")).toBe(MESSAGE_GRAINE);
    expect(normaliser(MESSAGE_GRAINE)).toBe("La graine est un nombre entier de 0 à 2 147 483 647.");
  });
  it("refuse un collage qui n'est pas fait que de chiffres au lieu de le réécrire en silence", () => {
    expect(erreurGraine("1.5")).toBe(MESSAGE_GRAINE);
    expect(erreurGraine("-5")).toBe(MESSAGE_GRAINE);
    expect(erreurGraine("abc")).toBe(MESSAGE_GRAINE);
  });
});

describe("insecables", () => {
  it("colle %, €, deux-points et guillemets à ce qui les précède", () => {
    expect(insecables("Proche : 27,6 % sur 43 894 € (« a »)")).toBe("Proche\u00a0: 27,6\u00a0% sur 43\u00a0894\u00a0€ («\u00a0a\u00a0»)");
  });
  it("garde le jour et le mois d'une date courte ensemble", () => {
    expect(insecables("semaine du 4 oct. : 43 894 €")).toBe("semaine du 4\u00a0oct.\u00a0: 43\u00a0894\u00a0€");
  });
  it("laisse les autres espaces tranquilles", () => {
    expect(insecables("sur les 40 dernières semaines")).toBe("sur les 40 dernières semaines");
  });
});
