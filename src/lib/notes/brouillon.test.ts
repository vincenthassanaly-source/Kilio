import { beforeEach, describe, expect, it } from "vitest";
import { aGarder, ecrireBrouillon, lireBrouillon, oublierBrouillon, type SaisieNote } from "./brouillon";

const vide: SaisieNote = {
  titre: "",
  type: "texte",
  contenu: "",
  couleur: null,
  tagIds: [],
  nouveauxTags: "",
  items: [],
  nouvelItem: "",
};

beforeEach(() => localStorage.clear());

describe("brouillon de note", () => {
  it("se relit par note, sans déborder sur une autre ni sur la création", () => {
    ecrireBrouillon("a", { saisie: { ...vide, titre: "A" }, depart: null });
    expect(lireBrouillon("a")?.saisie.titre).toBe("A");
    expect(lireBrouillon("b")).toBeNull();
    expect(lireBrouillon(undefined)).toBeNull();
    oublierBrouillon("a");
    expect(lireBrouillon("a")).toBeNull();
  });

  it("disparaît après un mois ; un contenu illisible est ignoré", () => {
    ecrireBrouillon("a", { saisie: vide, depart: null }, 0);
    expect(lireBrouillon("a", 31 * 24 * 3_600_000)).toBeNull();
    localStorage.setItem("kilio:brouillon-note:nouvelle", "{abîmé");
    expect(lireBrouillon(undefined)).toBeNull();
    expect(localStorage).toHaveLength(0);
  });

  it("création : seul du texte compte ; édition : tout écart compte, l'ordre des tags non", () => {
    expect(aGarder({ ...vide, type: "checklist", couleur: "sauge" }, vide, false)).toBe(false);
    expect(aGarder({ ...vide, items: ["Pain"] }, vide, false)).toBe(true);
    expect(aGarder({ ...vide, nouvelItem: "Pain" }, vide, false)).toBe(true);
    const note = { ...vide, titre: "A", tagIds: ["1", "2"] };
    expect(aGarder({ ...note, tagIds: ["2", "1"] }, note, true)).toBe(false);
    expect(aGarder({ ...note, couleur: "sauge" }, note, true)).toBe(true);
  });
});
