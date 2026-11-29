import { describe, expect, it } from "vitest";
import {
  AUTRES_CHARGES_EXTERNES_PART_CA,
  COMPOSITION_CA,
  COTISATIONS_EXPLOITANT_PART_CA,
  IMPOTS_TAXES_PART_CA,
  keur,
  loyerSelonCa,
  mbgSelonCa,
  multipleEbe,
} from "./cgp";

describe("keur", () => {
  it("convertit des milliers d'euros en centimes", () => {
    expect(keur(1)).toBe(100000);
    expect(keur(2511.1)).toBe(251110000);
    expect(keur(105.6)).toBe(10560000);
  });
});

describe("composition du chiffre d'affaires", () => {
  it("somme à 100 % et retrouve les parts CGP (87,7 % de ventes, 9,1 % d'honoraires, 3,2 % de prestations)", () => {
    const { ventes, honorairesDispensation, autresPrestations } = COMPOSITION_CA;
    expect(ventes + honorairesDispensation + autresPrestations).toBeCloseTo(1, 4);
    expect(ventes).toBeCloseTo(0.8773, 4);
    expect(honorairesDispensation).toBeCloseTo(0.091, 3);
    expect(autresPrestations).toBeCloseTo(0.0317, 4);
  });
});

describe("mbgSelonCa", () => {
  it("lit la tranche de chiffre d'affaires, la borne haute étant exclue", () => {
    expect(mbgSelonCa(keur(900))).toBe(0.2946);
    expect(mbgSelonCa(keur(1000))).toBe(0.2871);
    expect(mbgSelonCa(keur(2194))).toBe(0.2793);
    expect(mbgSelonCa(keur(3905.6))).toBe(0.2787);
    expect(mbgSelonCa(keur(5000))).toBe(0.2861);
  });
});

describe("multipleEbe", () => {
  it("croît avec la taille de l'officine", () => {
    expect(multipleEbe(keur(900))).toBe(5.63);
    expect(multipleEbe(keur(1500))).toBe(6.93);
    expect(multipleEbe(keur(2500))).toBe(7.17);
    expect(multipleEbe(keur(3500))).toBe(7.24);
  });
});

describe("loyerSelonCa", () => {
  it("passe de 2,18 % à 1,23 % du CA, en interpolant entre 1 et 2,5 M€", () => {
    expect(loyerSelonCa(keur(500))).toBe(0.0218);
    expect(loyerSelonCa(keur(1000))).toBe(0.0218);
    expect(loyerSelonCa(keur(1750))).toBeCloseTo((0.0218 + 0.0123) / 2, 10);
    expect(loyerSelonCa(keur(2500))).toBe(0.0123);
    expect(loyerSelonCa(keur(4000))).toBe(0.0123);
  });
});

describe("charges de l'officine moyenne", () => {
  it("retrouve l'EBE moyen de 10,13 % du CA à partir des postes de charges", () => {
    // MBG 28,30 % − charges externes 5,08 % − impôts 0,41 % − personnel 10,99 % − cotisations 1,70 %
    const ebe = 0.283 - (AUTRES_CHARGES_EXTERNES_PART_CA + 0.0132) - IMPOTS_TAXES_PART_CA - 0.1099 - COTISATIONS_EXPLOITANT_PART_CA;
    expect(ebe).toBeCloseTo(0.1013, 3);
  });
});
