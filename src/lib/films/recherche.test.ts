import { describe, expect, it } from "vitest";
import { PAGES_VIDES_MAX, doitEnchainer, type EtatPages } from "./recherche";

const vide: EtatPages = { enCours: false, enErreur: false, nbFilms: 0, nbPages: 1, resteDesPages: true };

describe("doitEnchainer", () => {
  it("enchaîne tant que les pages reçues sont vides", () => {
    expect(doitEnchainer(vide)).toBe(true);
  });

  it("s'arrête au plafond, à la dernière page ou dès qu'un film est trouvé", () => {
    expect(doitEnchainer({ ...vide, nbPages: PAGES_VIDES_MAX })).toBe(false);
    expect(doitEnchainer({ ...vide, resteDesPages: false })).toBe(false);
    expect(doitEnchainer({ ...vide, nbFilms: 1 })).toBe(false);
  });

  it("ne relance ni pendant un chargement ni après une erreur (pas de boucle)", () => {
    expect(doitEnchainer({ ...vide, enCours: true })).toBe(false);
    expect(doitEnchainer({ ...vide, enErreur: true })).toBe(false);
  });
});
