import { describe, expect, it } from "vitest";
import { lundiDeSemaineDeJeu } from "../calendrier";
import { DEBUT_SIMULABLE, MARGE_GROSSISTE } from "./donnees";
import { REFORMES, reformesDeLaSemaine, reformesEntre } from "./reformes";

describe("réformes", () => {
  it("ont des identifiants uniques et des dates dans la période simulable", () => {
    expect(new Set(REFORMES.map((r) => r.id)).size).toBe(REFORMES.length);
    for (const r of REFORMES) expect(r.date >= DEBUT_SIMULABLE).toBe(true);
  });

  it("tombent à la troisième semaine d'une partie commencée le 4 janvier 2027", () => {
    expect(reformesDeLaSemaine(lundiDeSemaineDeJeu("2027-01-04", 2)).map((r) => r.id)).toEqual(["marge-grossiste-2027"]);
    expect(reformesDeLaSemaine(lundiDeSemaineDeJeu("2027-01-04", 1))).toEqual([]);
    expect(reformesDeLaSemaine(lundiDeSemaineDeJeu("2027-01-04", 3))).toEqual([]);
  });

  it("incluent les bornes de la période", () => {
    expect(reformesEntre("2027-01-20", "2027-01-20")).toHaveLength(1);
    expect(reformesEntre("2027-01-21", "2027-12-31")).toEqual([]);
  });

  it("restent cohérentes avec les règles : la marge grossiste change le jour de la réforme", () => {
    const reforme = REFORMES.find((r) => r.id === "marge-grossiste-2027")!;
    const nouvelle = MARGE_GROSSISTE.find((r) => r.valeur !== null)!;
    expect(nouvelle.valableDu).toBe(reforme.date);
  });
});
