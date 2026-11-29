import { describe, expect, it } from "vitest";
import { lundiDeSemaineDeJeu } from "../calendrier";
import { indiceSaisonnier, semaineDeLAnnee, type SegmentSaisonnier } from "./saison";

const SEGMENTS: SegmentSaisonnier[] = ["generiques", "standard", "chers", "otc", "para", "prestations"];

describe("semaineDeLAnnee", () => {
  it("repère la semaine par son jeudi", () => {
    expect(semaineDeLAnnee("2027-01-04")).toBe(0); // jeudi 7 janvier
    expect(semaineDeLAnnee("2027-01-11")).toBe(1);
    expect(semaineDeLAnnee("2027-12-27")).toBe(51);
  });
});

describe("indiceSaisonnier", () => {
  it.each(SEGMENTS)("%s : vaut 1 en moyenne sur 52 semaines", (segment) => {
    let somme = 0;
    for (let s = 0; s < 52; s++) somme += indiceSaisonnier(segment, lundiDeSemaineDeJeu("2027-01-04", s));
    expect(somme / 52).toBeCloseTo(1, 2);
  });

  it("place les pics en hiver (médication familiale), en été (parapharmacie) et à l'automne (vaccination)", () => {
    const indice = (segment: SegmentSaisonnier, semaine: number) => indiceSaisonnier(segment, lundiDeSemaineDeJeu("2027-01-04", semaine));
    expect(indice("otc", 1)).toBeGreaterThan(1.15);
    expect(indice("otc", 27)).toBeLessThan(0.85);
    expect(indice("para", 26)).toBeGreaterThan(1.1);
    expect(indice("para", 1)).toBeLessThan(0.9);
    expect(indice("prestations", 44)).toBeGreaterThan(1.5);
  });

  it("laisse inchangées les spécialités chères", () => {
    for (let s = 0; s < 52; s++) expect(indiceSaisonnier("chers", lundiDeSemaineDeJeu("2027-01-04", s))).toBe(1);
  });
});
