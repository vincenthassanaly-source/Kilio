import { describe, expect, it } from "vitest";
import { EBE_MOYEN_PAR_TRANCHE, keur } from "./cgp";
import { profilEconomique } from "./profil";
import { TYPOLOGIES, TYPOLOGIES_ORDRE } from "./typologies";

describe("typologies", () => {
  it("reprennent les quatre zones CGP, dont les parts somment à 100 %", () => {
    expect(TYPOLOGIES_ORDRE).toHaveLength(4);
    const total = TYPOLOGIES_ORDRE.reduce((s, t) => s + TYPOLOGIES[t].partOfficines, 0);
    expect(total).toBeCloseTo(1, 2);
    expect(TYPOLOGIES.centre_commercial.caMoyen).toBeGreaterThan(TYPOLOGIES.petite_ville.caMoyen);
    expect(TYPOLOGIES.petite_ville.caMoyen).toBeGreaterThan(TYPOLOGIES.rural.caMoyen);
    expect(TYPOLOGIES.rural.caMoyen).toBeGreaterThan(TYPOLOGIES.urbain.caMoyen);
  });
});

describe("profilEconomique", () => {
  const profils = Object.fromEntries(TYPOLOGIES_ORDRE.map((t) => [t, profilEconomique(t, TYPOLOGIES[t].caMoyen)])) as Record<
    (typeof TYPOLOGIES_ORDRE)[number],
    ReturnType<typeof profilEconomique>
  >;

  it.each(TYPOLOGIES_ORDRE)("%s : le CA se décompose sans perdre un centime", (type) => {
    const p = profils[type];
    expect(p.ventes + p.honorairesDispensation + p.autresPrestations).toBe(p.chiffreAffaires);
    expect(p.margeCommerciale + p.honorairesDispensation + p.autresPrestations).toBe(p.margeBruteGlobale);
    expect(p.ventes - p.achatsMarchandises).toBe(p.margeCommerciale);
    expect(p.margeBruteGlobale - p.chargesExternes - p.impotsTaxes - p.fraisPersonnel - p.cotisationsExploitant).toBe(p.ebe);
  });

  it.each(TYPOLOGIES_ORDRE)("%s : retrouve une marge commerciale proche de 18,3 % des ventes et un EBE plausible", (type) => {
    const p = profils[type];
    const margeSurVentes = p.margeCommerciale / p.ventes;
    expect(margeSurVentes).toBeGreaterThan(0.17);
    expect(margeSurVentes).toBeLessThan(0.19);
    const ebe = p.ebe / p.chiffreAffaires;
    expect(ebe).toBeGreaterThan(0.07);
    expect(ebe).toBeLessThan(0.12);
  });

  it("place l'EBE du centre commercial à ±5 % de l'EBE CGP de la tranche 2,5 à 4 M€ (321,1 K€)", () => {
    const reference = EBE_MOYEN_PAR_TRANCHE.find((t) => t.deCa === keur(2500))!.ebe;
    expect(Math.abs(profils.centre_commercial.ebe - reference) / reference).toBeLessThan(0.05);
  });

  it("garde l'ordre de rentabilité décrit par CGP : la zone rurale résiste mieux que l'urbain et le centre commercial", () => {
    const part = (t: keyof typeof profils) => profils[t].ebe / profils[t].chiffreAffaires;
    expect(part("rural")).toBeGreaterThan(part("urbain"));
    expect(part("urbain")).toBeGreaterThan(part("centre_commercial"));
  });

  it("charge davantage de loyer en urbain et en centre commercial qu'en zone rurale", () => {
    const loyerPartCa = (t: keyof typeof profils) => profils[t].loyer / profils[t].chiffreAffaires;
    expect(loyerPartCa("urbain")).toBeGreaterThan(loyerPartCa("rural"));
    expect(loyerPartCa("centre_commercial")).toBeGreaterThan(loyerPartCa("petite_ville"));
  });

  it("applique la marge brute de la tranche : plus élevée en taux pour une petite officine", () => {
    const petite = profilEconomique("rural", keur(800));
    expect(petite.margeBruteGlobale / petite.chiffreAffaires).toBeCloseTo(0.2946, 3);
  });

  it("refuse un chiffre d'affaires invalide", () => {
    expect(() => profilEconomique("urbain", 0)).toThrow(RangeError);
    expect(() => profilEconomique("urbain", -1)).toThrow(RangeError);
    expect(() => profilEconomique("urbain", 12.5)).toThrow(RangeError);
  });
});
