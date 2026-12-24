import { describe, expect, it } from "vitest";
import { creerIdsEnvoi } from "./idsEnvoi";

function compteur() {
  let n = 0;
  return () => `id-${++n}`;
}
const photo = (nom: string) => new File(["x"], nom, { type: "image/jpeg", lastModified: 1 });
function envoi(...fichiers: File[]) {
  const f = new FormData();
  fichiers.forEach((p) => f.append("fichiers", p));
  return f;
}

describe("creerIdsEnvoi", () => {
  it("redonne les mêmes identifiants au second essai, même si une photo a été retirée devant", () => {
    const ids = creerIdsEnvoi(compteur());
    const premier = envoi(photo("a.jpg"), photo("b.jpg"));
    ids.ajouter(premier);
    const second = envoi(photo("b.jpg"));
    ids.ajouter(second);
    expect(second.get("brouillon_id")).toBe(premier.get("brouillon_id"));
    expect(second.get("id:fichiers:0")).toBe(premier.get("id:fichiers:1"));
  });

  it("distingue deux exemplaires du même fichier", () => {
    const f = envoi(photo("a.jpg"), photo("a.jpg"));
    creerIdsEnvoi(compteur()).ajouter(f);
    expect(f.get("id:fichiers:0")).not.toBe(f.get("id:fichiers:1"));
  });

  it("ignore les fichiers vides, comme le serveur, et repart de zéro après un succès", () => {
    const ids = creerIdsEnvoi(compteur());
    const f = envoi(new File([], ""), photo("a.jpg"));
    f.append("fichier_recto", new File([], ""));
    ids.ajouter(f);
    expect(f.get("id:fichiers:0")).not.toBeNull();
    expect(f.has("id:fichiers:1")).toBe(false);
    expect(f.has("id:fichier_recto")).toBe(false);
    const avant = f.get("brouillon_id");
    ids.renouveler();
    ids.ajouter(f);
    expect(f.get("brouillon_id")).not.toBe(avant);
  });
});
