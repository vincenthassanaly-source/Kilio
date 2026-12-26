import { describe, expect, it } from "vitest";
import { calculer, choixDe, concerne, lirePoids, resumeDose, tranche, unites } from "./posologie";
import type { LigneDose } from "./types";

// Les milliers français sont séparés par une espace fine insécable.
const sansInsecables = (t: string | null) => t?.replace(/[\u00a0\u202f]/g, " ") ?? null;

const ligne = (plus: Partial<LigneDose>): LigneDose => ({
  id: "a", libelle: "", poids_min: null, poids_max: null, type: "par_kg", dose: "", dose_mg: null,
  mg_par_kg: null, mg_par_kg_max: null, base: "jour", prises_par_jour: null, max_mg_prise: null,
  max_mg_jour: null, note: "", ...plus,
});
const SUSPENSION = [{ nom: "500 mg/5 mL", mg: 500, ml: 5 }];

describe("lirePoids", () => {
  it("accepte la virgule et refuse ce qui n'est pas un poids plausible", () => {
    expect(lirePoids("14,5")).toBe(14.5);
    expect(lirePoids("14.5")).toBe(14.5);
    for (const faux of ["", "0", "-3", "14kg", "500", "1e2"]) expect(lirePoids(faux)).toBeNull();
  });
});

describe("tranches", () => {
  it("inclut les deux bornes", () => {
    const l = { poids_min: 8, poids_max: 12 };
    expect([7.9, 8, 12, 12.1].map((p) => concerne(l, p))).toEqual([false, true, true, false]);
    expect(tranche(l)).toBe("8 à 12 kg");
  });
});

describe("calculer", () => {
  it("divise une dose par jour en prises et la convertit en mL", () => {
    const c = calculer(ligne({ mg_par_kg: 80, mg_par_kg_max: 90, prises_par_jour: 2 }), 14, SUSPENSION)!;
    expect(sansInsecables(c.parJour)).toBe("1 120 à 1 260 mg");
    expect(c.parPrise).toBe("560 à 630 mg");
    expect(c.volumes).toEqual(["500 mg/5 mL : 5,6 à 6,3 mL"]);
    expect(c.plafonne).toBe(false);
  });

  it("plafonne par jour et le dit", () => {
    const c = calculer(ligne({ mg_par_kg: 80, prises_par_jour: 2, max_mg_jour: 3000 }), 60, [])!;
    expect(sansInsecables(c.parPrise)).toBe("1 500 mg");
    expect(c.plafonne).toBe(true);
  });

  it("un plafond par prise abaisse aussi le total du jour", () => {
    const c = calculer(ligne({ mg_par_kg: 15, base: "prise", prises_par_jour: 4, max_mg_prise: 1000 }), 80, [])!;
    expect(sansInsecables(c.parPrise)).toBe("1 000 mg");
    expect(sansInsecables(c.parJour)).toBe("4 000 mg");
  });

  it("un plafond par jour abaisse la prise", () => {
    const c = calculer(ligne({ mg_par_kg: 15, base: "prise", prises_par_jour: 4, max_mg_jour: 3000 }), 60, [])!;
    expect(c.parPrise).toBe("750 mg");
  });

  it("sans nombre de prises, ne devine pas la dose par prise", () => {
    const c = calculer(ligne({ mg_par_kg: 50 }), 10, SUSPENSION)!;
    expect(c.parJour).toBe("500 mg");
    expect(c.parPrise).toBeNull();
    expect(c.volumes).toEqual([]);
  });

  it("ne calcule rien pour une dose écrite sans mg", () => {
    expect(calculer(ligne({ type: "fixe", dose: "1 suppositoire" }), 10, SUSPENSION)).toBeNull();
  });
});

it("résume la ligne telle qu'elle est écrite", () => {
  expect(sansInsecables(resumeDose(ligne({ mg_par_kg: 15, base: "prise", prises_par_jour: 4, max_mg_jour: 3000 })))).toBe(
    "15 mg/kg/prise, 4 prises par jour, max 3 000 mg par jour"
  );
});

it("n'applique une présentation buvable qu'à la forme qu'elle désigne", () => {
  const sirop = [{ nom: "Sirop 2,4 %", mg: 120, ml: 5, pour: "Sirop" }];
  const prise = { type: "fixe" as const, dose: "1 suppositoire", dose_mg: 120 };
  expect(calculer(ligne({ ...prise, libelle: "Sirop" }), 10, sirop)!.volumes).toEqual(["Sirop 2,4 % : 5 mL"]);
  expect(calculer(ligne({ ...prise, libelle: "Suppo" }), 10, sirop)!.volumes).toEqual([]);
});

it("fait un bouton par libellé, avec la condition à part", () => {
  const choix = choixDe([ligne({ id: "a", libelle: "Angine (dès 3 ans)" }), ligne({ id: "b", libelle: "Otite" }), ligne({ id: "c", libelle: "Otite" })]);
  expect(choix.map((c) => [c.nom, c.condition, c.lignes.length])).toEqual([
    ["Angine", "dès 3 ans", 1],
    ["Otite", "", 2],
  ]);
});

it("tire le nombre d'unités d'une dose écrite", () => {
  expect(unites("½ suppositoire de 100 mg (50 mg)")).toEqual(["½", "suppo"]);
  expect(unites("2 sachets de 200 mg")).toEqual(["2", "sachets"]);
  expect(unites("une cuillère")).toBeNull();
});
