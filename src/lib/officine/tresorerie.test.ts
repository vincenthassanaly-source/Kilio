import { describe, expect, it } from "vitest";
import { creerEtatInitial } from "./moteur/etat";
import { avancerSemaine } from "./moteur/semaine";
import { genererOfficine } from "./scenarios/reprise";
import { fluxDeTresorerie, variationTresorerie } from "./tresorerie";

const officine = genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" });

/** Joue `n` semaines et renvoie la dernière (pièces et trésorerie avant / après). */
function semaine(n: number) {
  let etat = creerEtatInitial(officine);
  let resultat = avancerSemaine(etat);
  let avant = etat.soldes["512"] ?? 0;
  for (let i = 1; i < n; i++) {
    etat = resultat.etat;
    avant = etat.soldes["512"] ?? 0;
    resultat = avancerSemaine(etat);
  }
  return { pieces: resultat.pieces, avant, apres: resultat.rapport.tresorerie };
}

describe("fluxDeTresorerie", () => {
  it("décompose l'écart de trésorerie de la semaine : la somme des postes redonne exactement l'écart", () => {
    for (const n of [1, 4, 7, 8]) {
      const { pieces, avant, apres } = semaine(n);
      expect(variationTresorerie(fluxDeTresorerie(pieces))).toBe(apres - avant);
    }
  });

  it("range chaque mouvement de banque à sa place : encaissements, fournisseurs, mensualité, charges", () => {
    // Semaine 8 (fin février) : ventes et tiers payant encaissés, fournisseurs réglés, et la fin de mois (salaires, charges, échéance d'emprunt).
    const flux = fluxDeTresorerie(semaine(8).pieces);
    expect(flux.encaissements).toBeGreaterThan(0);
    expect(flux.fournisseurs).toBeGreaterThan(0);
    expect(flux.emprunt).toBeGreaterThan(0);
    expect(flux.charges).toBeGreaterThan(0);
    // Semaine 2 : rien de mensuel, ni emprunt ni charges.
    const calme = fluxDeTresorerie(semaine(2).pieces);
    expect(calme.emprunt).toBe(0);
    expect(calme.charges).toBe(0);
  });

  it("ne compte rien quand aucune pièce ne touche la banque", () => {
    expect(fluxDeTresorerie([])).toEqual({ encaissements: 0, fournisseurs: 0, emprunt: 0, charges: 0 });
  });
});
