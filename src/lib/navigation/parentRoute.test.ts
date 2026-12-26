import { describe, expect, it } from "vitest";
import { parentRoute, retourHistoriqueAutorise } from "./parentRoute";

const BARRE = ["/", "/nutrition", "/taches", "/habitudes"];

describe("parentRoute", () => {
  it("n'a pas de parent pour l'accueil", () => {
    expect(parentRoute("/", BARRE)).toBeNull();
  });

  it("ramène /plus à l'accueil", () => {
    expect(parentRoute("/plus", BARRE)).toBe("/");
  });

  it("ramène un module épinglé à l'accueil", () => {
    expect(parentRoute("/taches", BARRE)).toBe("/");
  });

  it("ramène un module non épinglé à la grille Plus", () => {
    expect(parentRoute("/courses", BARRE)).toBe("/plus");
    expect(parentRoute("/collection", BARRE)).toBe("/plus");
    expect(parentRoute("/musculation", BARRE)).toBe("/plus");
  });

  it("traite /series comme la racine du module Films et séries", () => {
    expect(parentRoute("/series", BARRE)).toBe("/plus");
    expect(parentRoute("/series", ["/", "/films", "/taches", "/habitudes"])).toBe("/");
    expect(parentRoute("/series/1396", BARRE)).toBe("/series");
  });

  it("suit l'épinglage personnalisé", () => {
    expect(parentRoute("/courses", ["/", "/courses", "/taches", "/habitudes"])).toBe("/");
  });

  it("remonte une sous-page d'un segment", () => {
    expect(parentRoute("/nutrition/recettes/abc", BARRE)).toBe("/nutrition/recettes");
    expect(parentRoute("/nutrition/recettes", BARRE)).toBe("/nutrition");
    expect(parentRoute("/collection/abc", BARRE)).toBe("/collection");
    expect(parentRoute("/musculation/exercices/e1", BARRE)).toBe("/musculation/exercices");
  });

  it("fait du Carnet la racine de Nutrition : pas de boucle /nutrition <-> /nutrition/journal", () => {
    expect(parentRoute("/nutrition", BARRE)).toBe("/");
    expect(parentRoute("/nutrition/journal", BARRE)).toBe("/");
    expect(parentRoute("/nutrition/journal", ["/", "/taches"])).toBe("/plus");
    expect(parentRoute("/nutrition/bilan", BARRE)).toBe("/nutrition");
    expect(parentRoute("/nutrition/menus", BARRE)).toBe("/nutrition");
  });

  it("ramène l'éditeur de routine à l'accueil Musculation, et la séance en direct aussi", () => {
    expect(parentRoute("/musculation/routines/abc", BARRE)).toBe("/musculation");
    expect(parentRoute("/musculation/routines/nouvelle", BARRE)).toBe("/musculation");
  });

  it("ramène une feuille d'un autre jour au calendrier de relecture, et le calendrier à la feuille du soir", () => {
    expect(parentRoute("/journal/2026-10-12", BARRE)).toBe("/journal/calendrier");
    expect(parentRoute("/journal/calendrier", BARRE)).toBe("/journal");
    expect(parentRoute("/journal", BARRE)).toBe("/plus");
    expect(parentRoute("/musculation/seance", BARRE)).toBe("/musculation");
  });

  it("remonte les statistiques Musculation d'un cran à la fois", () => {
    expect(parentRoute("/musculation/stats", BARRE)).toBe("/musculation");
    expect(parentRoute("/musculation/stats/abc", BARRE)).toBe("/musculation/stats");
  });

  it("remonte l'historique Musculation d'un cran à la fois", () => {
    expect(parentRoute("/musculation/historique", BARRE)).toBe("/musculation");
    expect(parentRoute("/musculation/historique/nouvelle", BARRE)).toBe("/musculation/historique");
    expect(parentRoute("/musculation/historique/abc", BARRE)).toBe("/musculation/historique");
    expect(parentRoute("/musculation/historique/abc/modifier", BARRE)).toBe("/musculation/historique/abc");
  });

  it("ramène une fiche Mémo et la révision à l'accueil du module", () => {
    expect(parentRoute("/memo/abc", BARRE)).toBe("/memo");
    expect(parentRoute("/memo/revision", BARRE)).toBe("/memo");
  });

  it("ignore le slash final et retombe sur l'accueil pour une route inconnue", () => {
    expect(parentRoute("/taches/", BARRE)).toBe("/");
    expect(parentRoute("/inconnu/x", BARRE)).toBe("/");
  });
});

describe("retourHistoriqueAutorise : Journal ouvert depuis le Bilan", () => {
  it("ramène au Bilan quand le Journal porte from=bilan", () => {
    expect(retourHistoriqueAutorise("/nutrition/journal", "/nutrition/bilan", "?date=2026-10-02&from=bilan")).toBe(true);
    expect(retourHistoriqueAutorise("/nutrition/journal/", "/nutrition/bilan", "?from=bilan")).toBe(true);
  });

  it("garde le retour vers l'accueil Nutrition sans from=bilan", () => {
    expect(retourHistoriqueAutorise("/nutrition/journal", "/nutrition/bilan", "?date=2026-10-02")).toBe(false);
    expect(retourHistoriqueAutorise("/nutrition/journal", "/nutrition/bilan")).toBe(false);
  });

  it("ne s'applique qu'au retour vers le Bilan", () => {
    expect(retourHistoriqueAutorise("/nutrition/journal", "/nutrition", "?from=bilan")).toBe(false);
    expect(retourHistoriqueAutorise("/nutrition/recettes", "/nutrition/bilan", "?from=bilan")).toBe(false);
  });
});

describe("retourHistoriqueAutorise : Revue", () => {
  it("ramène à la Revue un jour des 7 prochains jours ouvert dans l'Agenda (from=revue)", () => {
    expect(retourHistoriqueAutorise("/agenda", "/revue", "?date=2026-10-12&from=revue")).toBe(true);
    expect(retourHistoriqueAutorise("/agenda/", "/revue", "?from=revue")).toBe(true);
  });

  it("garde le retour logique de l'Agenda sans from=revue ou vers une autre page", () => {
    expect(retourHistoriqueAutorise("/agenda", "/revue", "?date=2026-10-12")).toBe(false);
    expect(retourHistoriqueAutorise("/agenda", "/revue")).toBe(false);
    expect(retourHistoriqueAutorise("/agenda", "/", "?from=revue")).toBe(false);
  });

  it("la Revue revient à Aujourd'hui ou à Plus, d'où on l'a ouverte", () => {
    expect(retourHistoriqueAutorise("/revue", "/")).toBe(true);
    expect(retourHistoriqueAutorise("/revue", "/plus")).toBe(true);
    expect(retourHistoriqueAutorise("/revue", "/taches")).toBe(false);
  });

  it("la Revue est un module de la grille Plus : parent logique /plus", () => {
    expect(parentRoute("/revue", BARRE)).toBe("/plus");
  });
});
