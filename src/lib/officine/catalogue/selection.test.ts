import { describe, expect, it } from "vitest";
import { poidsEstime, selectionner } from "./selection";
import type { ProduitCatalogue } from "./types";

function produit(cip13: string, partiel: Partial<ProduitCatalogue> = {}): ProduitCatalogue {
  return {
    cip13,
    cis: "1",
    libelle: "boîte",
    denomination: "SPECIALITE",
    titulaire: null,
    prixMedicamentTtc: 1500,
    honoraireTtc: 102,
    prixPublicTtc: 1602,
    pfht: 1200,
    ecartPrix: 0,
    tauxRemboursement: 65,
    groupeGenerique: null,
    typeGenerique: null,
    categorieRemise: "autre_remboursable",
    categorieTva: "remboursable",
    rupture: null,
    poidsDemande: 0,
    sourcePoids: "estime",
    ...partiel,
  };
}

describe("poidsEstime (repli)", () => {
  it("favorise les génériques peu chers sur les spécialités coûteuses", () => {
    const generiqueBonMarche = produit("1", { typeGenerique: "generique", prixMedicamentTtc: 500 });
    const princeps = produit("2", { typeGenerique: "princeps", prixMedicamentTtc: 3000 });
    const cher = produit("3", { prixMedicamentTtc: 100000 });
    expect(poidsEstime(generiqueBonMarche)).toBeGreaterThan(poidsEstime(princeps));
    expect(poidsEstime(princeps)).toBeGreaterThan(poidsEstime(cher));
  });
});

describe("selectionner", () => {
  const produits = [
    produit("3400900000001", { typeGenerique: "generique", prixMedicamentTtc: 500 }),
    produit("3400900000002", { typeGenerique: "princeps", prixMedicamentTtc: 3000 }),
    produit("3400900000003", { prixMedicamentTtc: 100000 }),
    produit("3400900000004", { typeGenerique: "generique", prixMedicamentTtc: 500 }),
  ];

  it("retient les mieux pondérés, à égalité par CIP13, et normalise les poids à 1", () => {
    const retenus = selectionner(produits, 3);
    expect(retenus.map((p) => p.cip13)).toEqual(["3400900000001", "3400900000004", "3400900000002"]);
    expect(retenus.reduce((s, p) => s + p.poidsDemande, 0)).toBeCloseTo(1, 10);
    expect(retenus.every((p) => p.sourcePoids === "estime")).toBe(true);
  });

  it("est déterministe et ne modifie pas ses entrées", () => {
    const avant = JSON.stringify(produits);
    expect(selectionner(produits, 3)).toEqual(selectionner([...produits].reverse(), 3));
    expect(JSON.stringify(produits)).toBe(avant);
  });

  it("utilise les boîtes réelles d'Open Medic quand elles sont fournies", () => {
    const boites = new Map([
      ["3400900000003", 900],
      ["3400900000002", 100],
    ]);
    const retenus = selectionner(produits, 10, boites);
    expect(retenus.map((p) => p.cip13)).toEqual(["3400900000003", "3400900000002"]);
    expect(retenus[0].poidsDemande).toBeCloseTo(0.9, 10);
    expect(retenus.every((p) => p.sourcePoids === "open_medic")).toBe(true);
  });

  it("retombe sur l'estimation si le fichier de volumes est vide", () => {
    expect(selectionner(produits, 10, new Map()).every((p) => p.sourcePoids === "estime")).toBe(true);
  });

  it("plafonne les boîtes par groupe générique dans le repli, pas avec des volumes réels", () => {
    const groupe = Array.from({ length: 6 }, (_, i) =>
      produit(`34009000001${i}0`, { typeGenerique: "generique", groupeGenerique: "10", prixMedicamentTtc: 500 }),
    );
    const autre = produit("3400900000999", { typeGenerique: "princeps", groupeGenerique: "11", prixMedicamentTtc: 3000 });
    const retenus = selectionner([...groupe, autre], 10);
    expect(retenus.filter((p) => p.groupeGenerique === "10")).toHaveLength(3);
    expect(retenus.some((p) => p.groupeGenerique === "11")).toBe(true);

    const boites = new Map(groupe.map((p) => [p.cip13, 100]));
    expect(selectionner(groupe, 10, boites)).toHaveLength(6);
  });

  it("renvoie tout le catalogue si la taille dépasse son effectif, et rien pour un catalogue vide", () => {
    expect(selectionner(produits, 100)).toHaveLength(4);
    expect(selectionner([], 10)).toEqual([]);
  });

  it("refuse une taille invalide", () => {
    expect(() => selectionner(produits, 0)).toThrow(RangeError);
    expect(() => selectionner(produits, 2.5)).toThrow(RangeError);
  });
});
