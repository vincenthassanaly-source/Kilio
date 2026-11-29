import { describe, expect, it } from "vitest";
import { parserDisponibilites, parserGeneriques, parserPresentations, parserSpecialites } from "./bdpm";
import { construireCatalogue } from "./produits";

const t = (...colonnes: string[]) => colonnes.join("\t");
const DATE = "2026-11-29";

const presentation = (cis: string, cip13: string, prix: string, opts: { statut?: string; etat?: string; taux?: string } = {}) =>
  t(
    cis,
    cip13.slice(3, 10),
    "boîte de 30",
    opts.statut ?? "Présentation active",
    opts.etat ?? "Déclaration de commercialisation",
    "16/03/2011",
    cip13,
    "oui",
    opts.taux ?? "65%",
    prix,
    prix ? "25,36" : "",
    "1,02",
    "",
  );

const specialite = (cis: string, etat = "Commercialisée") =>
  t(cis, `SPECIALITE ${cis}`, "comprimé", "orale", "Autorisation active", "Procédure nationale", etat, "12/03/1998", "", "", " LABO TEST", "Non");

describe("construireCatalogue", () => {
  const entrees = {
    presentations: parserPresentations(
      [
        presentation("1", "3400900000011", "24,34"), // générique, en tension
        presentation("2", "3400900000028", "12,81"), // princeps, sans rupture
        presentation("1", "3400900000035", "24,34", { statut: "Présentation supprimée" }),
        presentation("1", "3400900000042", "24,34", { etat: "Déclaration d'arrêt de commercialisation" }),
        presentation("9", "3400900000059", "24,34"), // spécialité inconnue
        presentation("3", "3400900000066", "24,34"), // spécialité non commercialisée
        presentation("2", "3400900000073", "24,34", { taux: "" }), // non remboursable
        presentation("2", "3400900000080", ""), // prix absent
        presentation("2", "3400900000097", "0,10"), // prix inférieur au plancher des marges
      ].join("\n"),
    ),
    specialites: parserSpecialites([specialite("1"), specialite("2"), specialite("3", "Non commercialisée")].join("\n")),
    generiques: parserGeneriques([t("10", "GROUPE A", "1", "1", "1"), t("10", "GROUPE A", "2", "0", "2")].join("\n")),
    disponibilites: parserDisponibilites(t("1", "", "2", "Tension d'approvisionnement", "01/09/2026", "02/11/2026", "", "https://ansm.sante.fr/x")),
  };
  const { produits, rejets } = construireCatalogue(entrees, DATE);

  it("ne garde que les boîtes remboursables en vente avec un prix cohérent", () => {
    expect(produits.map((p) => p.cip13)).toEqual(["3400900000011", "3400900000028"]);
  });

  it("compte les rejets par raison", () => {
    expect(rejets).toEqual({
      presentation_inactive: 1,
      non_commercialisee: 1,
      specialite_inconnue: 1,
      specialite_non_commercialisee: 1,
      non_remboursable: 1,
      prix_absent: 1,
      prix_incoherent: 1,
    });
  });

  it("reconstitue le PFHT avec au plus 1 centime d'écart", () => {
    for (const p of produits) {
      expect(p.pfht).toBeGreaterThan(0);
      expect(p.pfht).toBeLessThan(p.prixMedicamentTtc);
      expect([0, 1]).toContain(p.ecartPrix);
    }
  });

  it("classe les catégories de remise, de TVA et de génériques", () => {
    const [generique, princeps] = produits;
    expect(generique).toMatchObject({ typeGenerique: "generique", groupeGenerique: "10", categorieRemise: "generique", categorieTva: "remboursable" });
    expect(princeps).toMatchObject({ typeGenerique: "princeps", categorieRemise: "autre_remboursable" });
  });

  it("reprend prix public, honoraire, taux, titulaire et rupture", () => {
    const [generique, princeps] = produits;
    expect(generique).toMatchObject({
      prixMedicamentTtc: 2434,
      prixPublicTtc: 2536,
      honoraireTtc: 102,
      tauxRemboursement: 65,
      titulaire: "LABO TEST",
      denomination: "SPECIALITE 1",
      rupture: "tension",
    });
    expect(princeps.rupture).toBeNull();
  });

  it("laisse la pondération à la sélection", () => {
    expect(produits.every((p) => p.poidsDemande === 0 && p.sourcePoids === "estime")).toBe(true);
  });
});
