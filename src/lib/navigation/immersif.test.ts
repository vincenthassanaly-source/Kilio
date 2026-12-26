import { describe, expect, it } from "vitest";
import { barreBasseMasquee, seanceFlottanteMasquee } from "./immersif";

describe("barreBasseMasquee", () => {
  it("masque la barre du bas sur la séance en direct, avec ou sans slash final", () => {
    expect(barreBasseMasquee("/musculation/seance")).toBe(true);
    expect(barreBasseMasquee("/musculation/seance/")).toBe(true);
  });

  it("masque la barre sur la feuille du soir et sur celle d'un autre jour, mais pas sur le calendrier", () => {
    expect(barreBasseMasquee("/journal")).toBe(true);
    expect(barreBasseMasquee("/journal/2026-10-12")).toBe(true);
    expect(barreBasseMasquee("/journal/calendrier")).toBe(false);
  });

  it("masque la barre sur une partie d'officine (sa barre de jeu la remplace), pas sur la liste des parties", () => {
    expect(barreBasseMasquee("/officine/0002afa2-958b-48f0-a98a-a05081108d59")).toBe(true);
    expect(barreBasseMasquee("/officine")).toBe(false);
    // La séance en cours, elle, reste rappelée (et son repos sonne) pendant qu'on joue.
    expect(seanceFlottanteMasquee("/officine/0002afa2-958b-48f0-a98a-a05081108d59")).toBe(false);
    expect(seanceFlottanteMasquee("/musculation/seance")).toBe(true);
  });

  it("masque la barre sur une fiche mémo (plein écran), pas sur la liste ni la révision", () => {
    expect(barreBasseMasquee("/memo/0002afa2-958b-48f0-a98a-a05081108d59")).toBe(true);
    expect(barreBasseMasquee("/memo")).toBe(false);
    expect(barreBasseMasquee("/memo/revision")).toBe(false);
  });

  it("la garde partout ailleurs, y compris dans le reste du module", () => {
    for (const chemin of ["/", "/musculation", "/musculation/historique", "/musculation/routines/abc", "/musculation/stats", "/plus"]) {
      expect(barreBasseMasquee(chemin)).toBe(false);
    }
  });
});
