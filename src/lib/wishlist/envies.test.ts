import { describe, expect, it } from "vitest";
import { lirePrix, nettoyerEnvie, trierEnvies, versSaisie, type Envie } from "./envies";

function envie(id: string, prix: number | null, created_at: string): Envie {
  return { id, nom: id, prix_estime: prix, image_url: null, created_at, updated_at: created_at };
}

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
});

describe("nettoyerEnvie", () => {
  it("exige un nom et le nettoie", () => {
    expect(nettoyerEnvie({ nom: "   ", prix: "" })).toEqual({ ok: false, erreur: "Le nom est requis." });
    expect(nettoyerEnvie({ nom: "  Casque   audio ", prix: "89,5" })).toEqual({
      ok: true,
      valeur: { nom: "Casque audio", prix_estime: 89.5 },
    });
  });
  it("accepte l'absence de prix et refuse un prix invalide", () => {
    expect(nettoyerEnvie({ nom: "Lampe", prix: "" })).toEqual({ ok: true, valeur: { nom: "Lampe", prix_estime: null } });
    expect(nettoyerEnvie({ nom: "Lampe", prix: "beaucoup" }).ok).toBe(false);
  });
});

describe("versSaisie", () => {
  it("remet le prix au format français", () => {
    expect(versSaisie(envie("a", 49.9, "2026-01-01")).prix).toBe("49,9");
    expect(versSaisie(envie("a", null, "2026-01-01")).prix).toBe("");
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
