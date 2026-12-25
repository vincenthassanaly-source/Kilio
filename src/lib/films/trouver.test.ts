import { describe, expect, it } from "vitest";
import { classerResultats, lireRequeteFilm, titreCite } from "./trouver";

it.each([
  ["voir Dune", "Dune"],
  ["Regarder la série Severance", "Severance"],
  ["à voir le film Dune", "Dune"],
  ["Le Parrain", "Le Parrain"],
  ["voir", "voir"],
])("titreCite : %s", (phrase, titre) => {
  expect(titreCite(phrase)).toBe(titre);
});

it("l'année ne se lit qu'entre parenthèses : « 1917 » est un titre", () => {
  expect(lireRequeteFilm("Dune (1984)")).toEqual({ requete: "Dune", annee: 1984 });
  expect(lireRequeteFilm("1917")).toEqual({ requete: "1917", annee: null });
  expect(lireRequeteFilm("(1984)")).toEqual({ requete: "(1984)", annee: null });
});

describe("classerResultats", () => {
  const films = [
    { titre: "Dune : Deuxième partie", annee: 2024 },
    { titre: "Dune", annee: 2021 },
    { titre: "Dune", annee: 1984 },
  ];
  it("titre exact d'abord, puis l'ordre de TMDB ; l'année demandée passe devant", () => {
    expect(classerResultats(films, "dune", null).map((f) => f.annee)).toEqual([2021, 1984, 2024]);
    expect(classerResultats(films, "dune", 1984)[0].annee).toBe(1984);
  });
});
