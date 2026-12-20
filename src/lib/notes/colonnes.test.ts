import { describe, expect, it } from "vitest";
import { nombreDeColonnes, repartirEnColonnes } from "./colonnes";

describe("repartirEnColonnes", () => {
  it("remplit ligne par ligne (1 et 2 en haut, 3 et 4 ensuite)", () => {
    expect(repartirEnColonnes([1, 2, 3, 4, 5])).toEqual([
      [1, 3, 5],
      [2, 4],
    ]);
  });

  it("garde deux colonnes même vides ou avec un seul élément", () => {
    expect(repartirEnColonnes([])).toEqual([[], []]);
    expect(repartirEnColonnes(["a"])).toEqual([["a"], []]);
  });
});

describe("nombreDeColonnes", () => {
  it("garde deux colonnes à la taille de texte normale (358 px de grille, rem de 16 px)", () => {
    expect(nombreDeColonnes(358, 16)).toBe(2);
  });

  it("passe à une colonne quand le texte est agrandi (même largeur, rem de 32 px)", () => {
    expect(nombreDeColonnes(358, 32)).toBe(1);
    expect(nombreDeColonnes(358, 20)).toBe(1);
  });

  it("retombe sur deux colonnes sans mesure exploitable", () => {
    expect(nombreDeColonnes(0, 16)).toBe(2);
    expect(nombreDeColonnes(358, 0)).toBe(2);
    expect(nombreDeColonnes(Number.NaN, 16)).toBe(2);
  });
});
