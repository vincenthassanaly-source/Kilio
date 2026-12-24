import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { GLOSSAIRE, HYPOTHESES_MOTEUR, glossaireTrie, normaliser, rechercherTermes, taux, trouverTerme } from "./glossaire";

describe("glossaire", () => {
  it("n'a ni identifiant ni terme en double", () => {
    const ids = GLOSSAIRE.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const termes = GLOSSAIRE.map((t) => normaliser(t.terme));
    expect(new Set(termes).size).toBe(termes.length);
    const sigles = GLOSSAIRE.flatMap((t) => (t.sigle ? [t.sigle] : []));
    expect(new Set(sigles).size).toBe(sigles.length);
  });

  it("cite pour chaque entrée une définition, une explication, une source et une confiance", () => {
    for (const t of GLOSSAIRE) {
      expect(t.definition.trim().length, t.id).toBeGreaterThan(30);
      expect(t.pourquoi.trim().length, t.id).toBeGreaterThan(30);
      expect(t.source.libelle.trim(), t.id).not.toBe("");
      expect(["A", "B", "C", "N"], t.id).toContain(t.confiance);
    }
  });

  it("contient les notions clés et leurs sigles", () => {
    const sigles = GLOSSAIRE.flatMap((t) => (t.sigle ? [t.sigle] : []));
    for (const sigle of ["TFR", "MDL", "ROSP", "BFR", "EBE", "MBG", "CAF", "IS"]) expect(sigles).toContain(sigle);
    for (const id of [
      "honoraires-dispensation",
      "tiers-payant",
      "remise-generiques",
      "achat-direct",
      "grossiste-repartiteur",
      "plafond-remise",
      "taux-de-service",
      "rotation-jours-de-stock",
      "demarque",
      "fonds-de-roulement",
    ]) {
      expect(trouverTerme(id), id).toBeDefined();
    }
  });

  it("réutilise les règles du moteur plutôt que des chiffres écrits à la main", () => {
    const mdl = trouverTerme("mdl");
    expect(mdl?.confiance).toBe("A");
    expect(mdl?.definition).toContain("10 % jusqu'à 1,91");
    expect(mdl?.definition).toContain("5,5 %");
    expect(trouverTerme("plafond-remise")?.pourquoi).toContain("40 % pour les génériques");
    expect(trouverTerme("plafond-remise")?.pourquoi).toContain("2,5 % pour les autres remboursables");
    expect(trouverTerme("honoraires-dispensation")?.definition).toContain("1,00");
    expect(trouverTerme("is")?.definition).toContain("15 %");
    expect(trouverTerme("is")?.definition).toContain("25 %");
    expect(trouverTerme("mbg")?.pourquoi).toContain("28,3 %");
    expect(trouverTerme("ebe")?.pourquoi).toContain("10,13 %");
  });

  it("marque non sourcées (N) les hypothèses du moteur", () => {
    expect(trouverTerme("taux-de-service")?.confiance).toBe("N");
    expect(trouverTerme("demarque")?.confiance).toBe("N");
    expect(trouverTerme("engagement-volume")?.confiance).toBe("N");
  });

  it("décrit la sanction d'un engagement non tenu avec les constantes du moteur", () => {
    const pourquoi = trouverTerme("engagement-volume")?.pourquoi ?? "";
    expect(pourquoi).toContain("plus de 10 points sous ta promesse");
    expect(pourquoi).toContain("pour ta part réelle, moins 3 points");
    expect(pourquoi).toContain("perd 15 points");
    expect(pourquoi).toContain("refacturée");
    expect(pourquoi).toContain("les semaines où tu étais à plus de 10 points sous ta promesse");
    expect(pourquoi).not.toContain("les semaines où tu étais sous ta promesse");
    expect(pourquoi).toContain("refuse de renégocier pendant 13 semaines");
  });

  it("renvoie les termes triés, et recherche sans tenir compte des accents ni de la casse", () => {
    const tries = glossaireTrie().map((t) => t.terme);
    expect(tries).toEqual([...tries].sort((a, b) => a.localeCompare(b, "fr")));
    expect(rechercherTermes("")).toHaveLength(GLOSSAIRE.length);
    expect(rechercherTermes("tfr").map((t) => t.id)).toContain("tfr");
    expect(rechercherTermes("DEMARQUE").map((t) => t.id)).toEqual(["demarque"]);
    expect(rechercherTermes("marge dégressive").map((t) => t.id)).toContain("mdl");
    expect(rechercherTermes("marge degressive").map((t) => t.id)).toContain("mdl");
    expect(rechercherTermes("zzzz")).toEqual([]);
  });

  it("cherche aussi dans le « pourquoi » quand aucun terme ne répond directement (« trésorerie » ne renvoie plus un vide)", () => {
    const ids = rechercherTermes("trésorerie").map((t) => t.id);
    expect(ids.length).toBeGreaterThan(0);
    expect(ids).toContain("bfr");
    // Un terme qui répond directement garde la priorité : pas de bruit ajouté.
    expect(rechercherTermes("DEMARQUE").map((t) => t.id)).toEqual(["demarque"]);
  });

  it("cherche mot par mot et tolère le singulier ou le pluriel (« fond de roulement »)", () => {
    const ids = rechercherTermes("fond de roulement").map((t) => t.id);
    expect(ids).toContain("fonds-de-roulement");
    expect(ids).toContain("bfr");
    expect(rechercherTermes("remises generique").map((t) => t.id)).toContain("remise-generiques");
    expect(rechercherTermes("roulement fonds").map((t) => t.id)).toContain("fonds-de-roulement");
  });

  it("classe par pertinence : le nom de la notion avant sa définition", () => {
    expect(rechercherTermes("marge")[0].id).toBe("mbg");
    expect(rechercherTermes("stock")[0].id).toBe("rotation-jours-de-stock");
    expect(rechercherTermes("BFR")[0].id).toBe("bfr");
    // Sigle exact, puis début du nom : « fonds de roulement » avant « besoin en fonds de roulement ».
    expect(rechercherTermes("fonds de roulement").map((t) => t.id).slice(0, 2)).toEqual(["fonds-de-roulement", "bfr"]);
  });

  it("ne distingue pas « œ » de « oe »", () => {
    expect(normaliser("Mise en œuvre")).toBe(normaliser("mise en oeuvre"));
  });

  it("formate les taux sans décimale inutile", () => {
    expect(taux(0.4)).toBe("40 %");
    expect(taux(0.055)).toBe("5,5 %");
    expect(taux(0.07)).toBe("7 %");
    expect(taux(0.0693)).toBe("6,93 %");
  });
});

describe("hypothèses du moteur reprises par la pédagogie", () => {
  const source = readFileSync(join(process.cwd(), "src/lib/officine/moteur/semaine.ts"), "utf8");

  it("restent identiques à celles de moteur/semaine.ts", () => {
    const { base, pente, seuilJours, min, max } = HYPOTHESES_MOTEUR.tauxDeService;
    expect(source).toContain(`const tauxDeService = borner(1 - ${base} - ${pente} * Math.max(0, ${seuilJours} - joursDeStock), ${min}, ${max});`);
    expect(source).toContain(`const DEMARQUE_MENSUELLE = ${HYPOTHESES_MOTEUR.demarqueMensuelle};`);
  });
});
