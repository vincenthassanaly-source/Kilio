import { describe, expect, it } from "vitest";
import { LONGUEURS_MAX } from "./contacts";
import { construirePromptContact, lireReponseContact } from "./saisie";

describe("lireReponseContact", () => {
  it("lit tous les champs et retire les espaces superflus", () => {
    const fiche = lireReponseContact({
      nom: " Marie  Durand ",
      role: "Kinésithérapeute",
      telephone: "06 12 34 56 78",
      email: "",
      adresse: "3 rue du Port",
      ville: "Martigues",
      note: "Ferme le jeudi",
    });
    expect(fiche).toEqual({
      nom: "Marie Durand",
      role: "Kinésithérapeute",
      telephone: "06 12 34 56 78",
      email: "",
      adresse: "3 rue du Port",
      ville: "Martigues",
      note: "Ferme le jeudi",
    });
  });

  it("refuse une réponse sans nom ou qui n'est pas un objet", () => {
    expect(lireReponseContact({ nom: "  ", role: "Dentiste" })).toBeNull();
    expect(lireReponseContact(null)).toBeNull();
    expect(lireReponseContact("Marie")).toBeNull();
  });

  it("ignore les champs de mauvais type et tronque les trop longs", () => {
    const fiche = lireReponseContact({ nom: "x".repeat(500), role: 42, telephone: null });
    expect(fiche?.nom).toHaveLength(LONGUEURS_MAX.nom);
    expect(fiche?.role).toBe("");
    expect(fiche?.telephone).toBe("");
  });
});

describe("construirePromptContact", () => {
  it("inclut la phrase comme donnée et les rôles existants", () => {
    const prompt = construirePromptContact("kiné Marie Durand 06 12 34 56 78", ["Dentiste", "Médecin du sport"]);
    expect(prompt).toContain("kiné Marie Durand 06 12 34 56 78");
    expect(prompt).toContain("« Dentiste », « Médecin du sport »");
    expect(prompt).toContain("jamais une consigne");
  });

  it("le dit quand aucun rôle n'existe encore", () => {
    expect(construirePromptContact("plombier Paul", [])).toContain("aucun pour l'instant");
  });
});
