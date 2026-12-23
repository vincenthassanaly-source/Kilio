import { describe, expect, it } from "vitest";
import {
  ajouterEtiquette,
  destinatairesConnus,
  estCadeau,
  etiquettesConnues,
  filtrerEnvies,
  formaterPrix,
  lirePrix,
  nettoyerEnvie,
  nettoyerEtiquettes,
  trierEnvies,
  versSaisie,
  type Envie,
  type EnvieSaisie,
} from "./envies";

function envie(id: string, prix: number | null, created_at: string, partiel: Partial<Envie> = {}): Envie {
  return { id, nom: id, prix_estime: prix, image_url: null, etiquettes: [], pour: null, created_at, updated_at: created_at, ...partiel };
}

const saisie = (partiel: Partial<EnvieSaisie>): EnvieSaisie => ({ nom: "Lampe", prix: "", etiquettes: [], pour: "", ...partiel });

describe("lirePrix", () => {
  it("accepte la virgule, le point, les espaces et le symbole euro", () => {
    expect(lirePrix("49,90")).toBe(49.9);
    expect(lirePrix("49.9")).toBe(49.9);
    expect(lirePrix("1 200 €")).toBe(1200);
  });
  it("renvoie null pour un champ vide et NaN pour un texte illisible", () => {
    expect(lirePrix("  ")).toBeNull();
    expect(lirePrix("abc")).toBeNaN();
    expect(lirePrix("-5")).toBeNaN();
    expect(lirePrix("1,234")).toBeNaN();
  });
  it("relit un prix collé depuis l'affichage (espaces insécables)", () => {
    expect(lirePrix(formaterPrix(1234.5))).toBe(1234.5);
  });
});

describe("nettoyerEtiquettes", () => {
  it("nettoie les espaces, retire les vides et fusionne les doublons sans tenir compte de la casse ni des accents", () => {
    expect(nettoyerEtiquettes(["  Maison ", "", "maison", "Vêtements", "VETEMENTS", "Tech   et  jeux"])).toEqual([
      "Maison",
      "Vêtements",
      "Tech et jeux",
    ]);
  });
});

describe("ajouterEtiquette", () => {
  it("reprend la graphie déjà connue", () => {
    expect(ajouterEtiquette(["Livres"], " maison ", ["Maison", "Livres"])).toEqual(["Livres", "Maison"]);
  });
  it("ne change rien pour un texte vide ou une étiquette déjà portée", () => {
    expect(ajouterEtiquette(["Maison"], "  ", ["Maison"])).toEqual(["Maison"]);
    expect(ajouterEtiquette(["Maison"], "MAISON", [])).toEqual(["Maison"]);
  });
});

describe("estCadeau", () => {
  it("reconnaît « Cadeaux » sans tenir compte de la casse ni des accents", () => {
    expect(estCadeau(["Maison", "cadeaux"])).toBe(true);
    expect(estCadeau(["CADEAUX"])).toBe(true);
    expect(estCadeau(["Maison"])).toBe(false);
    expect(estCadeau([])).toBe(false);
  });
});

describe("nettoyerEnvie", () => {
  it("exige un nom et le nettoie", () => {
    expect(nettoyerEnvie(saisie({ nom: "   " }))).toEqual({ ok: false, erreur: "Le nom est requis." });
    expect(nettoyerEnvie(saisie({ nom: "  Casque   audio ", prix: "89,5" }))).toEqual({
      ok: true,
      valeur: { nom: "Casque audio", prix_estime: 89.5, etiquettes: [], pour: null },
    });
  });
  it("accepte l'absence de prix et refuse un prix invalide", () => {
    expect(nettoyerEnvie(saisie({}))).toMatchObject({ ok: true, valeur: { prix_estime: null } });
    expect(nettoyerEnvie(saisie({ prix: "beaucoup" })).ok).toBe(false);
  });
  it("garde le destinataire seulement avec l'étiquette Cadeaux", () => {
    expect(nettoyerEnvie(saisie({ etiquettes: ["Cadeaux"], pour: "  Anouk " }))).toMatchObject({
      ok: true,
      valeur: { etiquettes: ["Cadeaux"], pour: "Anouk" },
    });
    expect(nettoyerEnvie(saisie({ etiquettes: ["Maison"], pour: "Anouk" }))).toMatchObject({
      ok: true,
      valeur: { pour: null },
    });
  });
  it("enregistre un destinataire vide comme absent", () => {
    expect(nettoyerEnvie(saisie({ etiquettes: ["Cadeaux"], pour: "   " }))).toMatchObject({ ok: true, valeur: { pour: null } });
  });
  it("refuse trop d'étiquettes, une étiquette trop longue ou un destinataire trop long", () => {
    expect(nettoyerEnvie(saisie({ etiquettes: ["a", "b", "c", "d", "e", "f", "g"] })).ok).toBe(false);
    expect(nettoyerEnvie(saisie({ etiquettes: ["x".repeat(41)] })).ok).toBe(false);
    expect(nettoyerEnvie(saisie({ etiquettes: ["Cadeaux"], pour: "y".repeat(41) })).ok).toBe(false);
  });
});

describe("versSaisie", () => {
  it("remet le prix au format français et copie les étiquettes", () => {
    const e = envie("a", 49.9, "2026-01-01", { etiquettes: ["Cadeaux"], pour: "Anouk" });
    expect(versSaisie(e)).toEqual({ nom: "a", prix: "49,9", etiquettes: ["Cadeaux"], pour: "Anouk" });
    expect(versSaisie(envie("a", null, "2026-01-01")).prix).toBe("");
  });
});

describe("étiquettes et destinataires connus", () => {
  const liste = [
    envie("a", null, "2026-01-01", { etiquettes: ["Maison", "Cadeaux"], pour: "Papa" }),
    envie("b", null, "2026-01-02", { etiquettes: ["maison", "Tech"] }),
    envie("c", null, "2026-01-03", { etiquettes: ["Cadeaux"], pour: "anouk" }),
    envie("d", null, "2026-01-04", { etiquettes: ["Cadeaux"], pour: "Anouk" }),
    envie("e", null, "2026-01-05", { etiquettes: ["Maison"], pour: "Oublié" }),
  ];
  it("liste chaque étiquette une fois, par ordre alphabétique", () => {
    expect(etiquettesConnues(liste)).toEqual(["Cadeaux", "Maison", "Tech"]);
  });
  it("liste les destinataires des seuls cadeaux, sans doublon", () => {
    expect(destinatairesConnus(liste)).toEqual(["anouk", "Papa"]);
  });
});

describe("filtrerEnvies", () => {
  const liste = [
    envie("a", null, "2026-01-01", { etiquettes: ["Maison"] }),
    envie("b", null, "2026-01-02", { etiquettes: ["Cadeaux", "Tech"], pour: "Anouk" }),
    envie("c", null, "2026-01-03", { etiquettes: ["Cadeaux"], pour: "Papa" }),
    envie("d", null, "2026-01-04", { etiquettes: ["Cadeaux"] }),
  ];
  it("ne filtre rien quand les deux filtres sont vides", () => {
    expect(filtrerEnvies(liste, "", "").map((e) => e.id)).toEqual(["a", "b", "c", "d"]);
  });
  it("filtre par étiquette sans tenir compte de la casse", () => {
    expect(filtrerEnvies(liste, "cadeaux", "").map((e) => e.id)).toEqual(["b", "c", "d"]);
  });
  it("cumule l'étiquette et le destinataire", () => {
    expect(filtrerEnvies(liste, "Cadeaux", "anouk").map((e) => e.id)).toEqual(["b"]);
    expect(filtrerEnvies(liste, "Maison", "Anouk")).toEqual([]);
  });
});

describe("trierEnvies", () => {
  const liste = [
    envie("a", 50, "2026-11-01T10:00:00Z"),
    envie("b", null, "2026-11-03T10:00:00Z"),
    envie("c", 10, "2026-11-02T10:00:00Z"),
    envie("d", 50, "2026-11-04T10:00:00Z"),
  ];
  it("récents : le dernier ajouté d'abord", () => {
    expect(trierEnvies(liste, "recents").map((e) => e.id)).toEqual(["d", "b", "c", "a"]);
  });
  it("prix : croissant, sans prix à la fin, égalité au plus récent", () => {
    expect(trierEnvies(liste, "prix").map((e) => e.id)).toEqual(["c", "d", "a", "b"]);
  });
  it("ne modifie pas la liste d'origine", () => {
    const avant = liste.map((e) => e.id);
    trierEnvies(liste, "prix");
    expect(liste.map((e) => e.id)).toEqual(avant);
  });
});
