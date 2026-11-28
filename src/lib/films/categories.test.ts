import { describe, expect, it } from "vitest";
import { filtrerParGenres, genresDisponibles, grouperParGenre, lireGenres, nettoyerGenres } from "./categories";

const catalogue = [
  { id: 28, nom: "Action" },
  { id: 35, nom: "Comédie" },
  { id: 878, nom: "Science-Fiction" },
];
const f = (id: number, genres: number[] | null) => ({ id, genres });

describe("nettoyerGenres / lireGenres", () => {
  it("écarte les valeurs invalides et les doublons", () => {
    expect(nettoyerGenres([28, 28, "35", -1, 1.5, null, 878])).toEqual([28, 878]);
    expect(nettoyerGenres("x")).toEqual([]);
  });
  it("distingue « non renseigné » (null) de « aucun genre » ([])", () => {
    expect(lireGenres(undefined)).toBeNull();
    expect(lireGenres(null)).toBeNull();
    expect(lireGenres([])).toEqual([]);
  });
});

describe("genresDisponibles", () => {
  it("ne garde que les genres présents, avec leur effectif", () => {
    const r = genresDisponibles([f(1, [28, 878]), f(2, [28]), f(3, null)], catalogue);
    expect(r).toEqual([
      { id: 28, nom: "Action", effectif: 2 },
      { id: 878, nom: "Science-Fiction", effectif: 1 },
    ]);
  });
});

describe("filtrerParGenres", () => {
  const films = [f(1, [28, 878]), f(2, [28]), f(3, null)];
  it("ne filtre pas sans choix", () => {
    expect(filtrerParGenres(films, [])).toHaveLength(3);
  });
  it("exige tous les genres choisis (ET)", () => {
    expect(filtrerParGenres(films, [28, 878]).map((x) => x.id)).toEqual([1]);
    expect(filtrerParGenres(films, [28]).map((x) => x.id)).toEqual([1, 2]);
  });
  it("écarte les titres sans genre dès qu'un genre est choisi", () => {
    expect(filtrerParGenres([f(3, null)], [28])).toEqual([]);
  });
});

describe("grouperParGenre", () => {
  it("place un titre dans chacun de ses genres, par ordre alphabétique", () => {
    const r = grouperParGenre([f(1, [878, 28]), f(2, [35])], catalogue);
    expect(r.map((s) => [s.titre, s.films.map((x) => x.id)])).toEqual([
      ["Action", [1]],
      ["Comédie", [2]],
      ["Science-Fiction", [1]],
    ]);
  });
  it("range les titres sans genre connu dans « Sans catégorie », en dernier", () => {
    const r = grouperParGenre([f(1, null), f(2, [9999]), f(3, [28])], catalogue);
    expect(r.map((s) => s.titre)).toEqual(["Action", "Sans catégorie"]);
    expect(r[1].films.map((x) => x.id)).toEqual([1, 2]);
  });
});
