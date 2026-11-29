import { describe, expect, it } from "vitest";
import {
  dernierJourDuMois,
  estFerie,
  estFinDExercice,
  estFinDeMois,
  estJourOuvre,
  finsDeMoisDansLaSemaine,
  jourDeLaSemaine,
  joursDeLaSemaine,
  joursFeries,
  lundiDeLaSemaine,
  lundiDeSemaineDeJeu,
  moisDe,
  paques,
  semaineDeJeu,
} from "./calendrier";

describe("jour de la semaine", () => {
  it("compte à partir du lundi", () => {
    expect(jourDeLaSemaine("2027-01-04")).toBe(0); // lundi
    expect(jourDeLaSemaine("2027-01-10")).toBe(6); // dimanche
    expect(lundiDeLaSemaine("2027-01-20")).toBe("2027-01-18");
    expect(lundiDeLaSemaine("2027-01-18")).toBe("2027-01-18");
  });

  it("liste les 7 jours d'une semaine et refuse un jour qui n'est pas lundi", () => {
    expect(joursDeLaSemaine("2027-01-04")).toEqual([
      "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08", "2027-01-09", "2027-01-10",
    ]);
    expect(() => joursDeLaSemaine("2027-01-05")).toThrow(RangeError);
  });

  it("refuse une date invalide", () => {
    expect(() => jourDeLaSemaine("2027-02-30")).toThrow(RangeError);
    expect(() => jourDeLaSemaine("demain")).toThrow(RangeError);
  });
});

describe("semaines de jeu", () => {
  const debut = "2027-01-04";

  it("numérote les semaines depuis le début de partie", () => {
    expect(lundiDeSemaineDeJeu(debut, 0)).toBe("2027-01-04");
    expect(lundiDeSemaineDeJeu(debut, 2)).toBe("2027-01-18");
    expect(semaineDeJeu(debut, "2027-01-04")).toBe(0);
    expect(semaineDeJeu(debut, "2027-01-10")).toBe(0);
    expect(semaineDeJeu(debut, "2027-01-11")).toBe(1);
  });

  it("place le changement de marge des grossistes (20 janvier 2027) en troisième semaine", () => {
    expect(semaineDeJeu(debut, "2027-01-20")).toBe(2);
  });

  it("ramène un début de partie en cours de semaine à son lundi", () => {
    expect(lundiDeSemaineDeJeu("2027-01-06", 0)).toBe("2027-01-04");
  });
});

describe("Pâques et jours fériés", () => {
  it("calcule Pâques", () => {
    expect(paques(2024)).toBe("2024-03-31");
    expect(paques(2025)).toBe("2025-04-20");
    expect(paques(2026)).toBe("2026-04-05");
    expect(paques(2027)).toBe("2027-03-28");
  });

  it("liste les 11 fériés de 2027", () => {
    const f = joursFeries(2027);
    expect(f.size).toBe(11);
    expect(f.get("2027-03-29")).toBe("Lundi de Pâques");
    expect(f.get("2027-05-06")).toBe("Ascension");
    expect(f.get("2027-05-17")).toBe("Lundi de Pentecôte");
    expect(f.get("2027-12-25")).toBe("Noël");
  });

  it("reconnaît un férié", () => {
    expect(estFerie("2027-01-01")).toBe(true);
    expect(estFerie("2027-01-04")).toBe(false);
  });
});

describe("jours d'ouverture", () => {
  it("ouvre du lundi au samedi hors fériés", () => {
    expect(estJourOuvre("2027-01-04")).toBe(true); // lundi
    expect(estJourOuvre("2027-01-09")).toBe(true); // samedi
    expect(estJourOuvre("2027-01-03")).toBe(false); // dimanche
    expect(estJourOuvre("2027-01-01")).toBe(false); // férié (vendredi)
  });

  it("compte les jours ouvrés d'une semaine avec fériés", () => {
    const ouvres = (lundi: string) => joursDeLaSemaine(lundi).filter(estJourOuvre).length;
    expect(ouvres("2027-01-04")).toBe(6);
    expect(ouvres("2027-03-29")).toBe(5); // lundi de Pâques
    expect(ouvres("2027-05-03")).toBe(4); // jeudi 6 (Ascension) et samedi 8 mai fériés
  });
});

describe("mois et exercice", () => {
  it("connaît la longueur des mois, années bissextiles comprises", () => {
    expect(dernierJourDuMois(2027, 2)).toBe(28);
    expect(dernierJourDuMois(2028, 2)).toBe(29);
    expect(dernierJourDuMois(2027, 12)).toBe(31);
    expect(() => dernierJourDuMois(2027, 13)).toThrow(RangeError);
  });

  it("repère les fins de mois et d'exercice", () => {
    expect(estFinDeMois("2027-01-31")).toBe(true);
    expect(estFinDeMois("2028-02-29")).toBe(true);
    expect(estFinDeMois("2027-02-28")).toBe(true);
    expect(estFinDeMois("2027-01-30")).toBe(false);
    expect(estFinDExercice("2027-12-31")).toBe(true);
    expect(estFinDExercice("2027-11-30")).toBe(false);
    expect(moisDe("2027-01-31")).toBe("2027-01");
  });

  it("trouve les fins de mois d'une semaine", () => {
    expect(finsDeMoisDansLaSemaine("2027-01-25")).toEqual(["2027-01-31"]);
    expect(finsDeMoisDansLaSemaine("2027-01-04")).toEqual([]);
    expect(finsDeMoisDansLaSemaine("2027-03-29")).toEqual(["2027-03-31"]);
  });
});
