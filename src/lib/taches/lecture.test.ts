import { describe, expect, it } from "vitest";
import { aplatirRelationsTache, compterTachesParListe } from "./lecture";

describe("compterTachesParListe", () => {
  it("compte total et faites par liste", () => {
    expect(
      compterTachesParListe([
        { liste_id: "a", fait: true },
        { liste_id: "a", fait: false },
        { liste_id: "b", fait: false },
      ])
    ).toEqual({ a: { total: 2, faites: 1 }, b: { total: 1, faites: 0 } });
  });
});

describe("aplatirRelationsTache", () => {
  it("aplatit tags (sans les nuls) et images", () => {
    const brute = {
      id: "t",
      taches_tags: [{ tag: { id: "1", nom: "x", couleur: null } }, { tag: null }],
      tache_images: [{ id: "i" }],
    } as unknown as Parameters<typeof aplatirRelationsTache>[0];
    const r = aplatirRelationsTache(brute);
    expect(r.tags).toEqual([{ id: "1", nom: "x", couleur: null }]);
    expect(r.images).toEqual([{ id: "i" }]);
    expect("taches_tags" in r).toBe(false);
    expect("tache_images" in r).toBe(false);
  });
});
