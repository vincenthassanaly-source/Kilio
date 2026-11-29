import { describe, expect, it } from "vitest";
import { LIBELLES_POSTES, ORDRE_ACTIF, ORDRE_PASSIF, PLAN_COMPTABLE, compteParNumero } from "./plan";

describe("plan comptable", () => {
  it("a des numéros uniques et des libellés non vides", () => {
    const numeros = PLAN_COMPTABLE.map((c) => c.numero);
    expect(new Set(numeros).size).toBe(numeros.length);
    for (const c of PLAN_COMPTABLE) expect(c.libelle.trim()).not.toBe("");
  });

  it("donne un poste de bilan aux comptes d'actif et de passif, et seulement à eux", () => {
    for (const c of PLAN_COMPTABLE) {
      if (c.nature === "actif" || c.nature === "passif") expect(c.poste, c.numero).toBeDefined();
      else expect(c.poste, c.numero).toBeUndefined();
    }
  });

  it("range les comptes de charges en classe 6 et de produits en classe 7", () => {
    for (const c of PLAN_COMPTABLE) {
      if (c.nature === "charge") expect(c.numero.startsWith("6"), c.numero).toBe(true);
      if (c.nature === "produit") expect(c.numero.startsWith("7"), c.numero).toBe(true);
    }
  });

  it("retrouve un compte par son numéro", () => {
    expect(compteParNumero("512")?.libelle).toBe("Banque");
    expect(compteParNumero("9999")).toBeUndefined();
  });

  it("affiche chaque poste du bilan dans l'ordre de l'actif ou du passif", () => {
    const postesUtilises = new Set(PLAN_COMPTABLE.map((c) => c.poste).filter((p) => p !== undefined));
    for (const poste of postesUtilises) {
      expect(LIBELLES_POSTES[poste!]).toBeDefined();
      expect([...ORDRE_ACTIF, ...ORDRE_PASSIF]).toContain(poste);
    }
  });
});
