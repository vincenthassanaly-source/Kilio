import { expect, it } from "vitest";
import { vueRepas } from "./vue-repas";

const macros = { kcal_100g: 265, proteines_100g: 8, glucides_100g: 49, lipides_100g: 3 };
const sansValeurs = { kcal_portion: 500, proteines_portion: 1, glucides_portion: 1, lipides_portion: 1 };

it("écrit les quantités à la française, sans point décimal ni longue suite de décimales", () => {
  const pain = { ...macros, nom: "Pain", unite: "piece" as const, poids_unite_g: 25 };
  expect(vueRepas({ quantite: 37.5, aliment: pain, recette: null })?.detail).toBe("37,5 g (≈ 1,5 pièce)");
  expect(vueRepas({ quantite: 50, aliment: pain, recette: null })?.detail).toBe("50 g (≈ 2 pièces)");
  const recette = { ...sansValeurs, nom: "Tarte", portions: 4, recette_ingredients: [] };
  expect(vueRepas({ quantite: 2.5, aliment: null, recette })?.detail).toBe("2,5 portions");
  expect(vueRepas({ quantite: 1 / 3, aliment: null, recette })?.detail).toBe("0,33 portion");
});
