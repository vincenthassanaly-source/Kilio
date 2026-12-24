import { describe, expect, it } from "vitest";
import { LONGUEURS_NOTE, fusionnerAvecServeur, parseNoteInput } from "./saisie";

const depart = { titre: "T", contenu: "un\ndeux", couleur: null };

describe("fusionnerAvecServeur", () => {
  it("n'écrit rien quand rien n'a changé, sauts de ligne CR LF compris", () => {
    expect(fusionnerAvecServeur({ ...depart, contenu: "un\r\ndeux" }, depart, depart)).toEqual({ conflit: false, changements: {} });
  });

  it("garde la version du serveur pour un champ non touché", () => {
    const fusion = fusionnerAvecServeur(depart, { ...depart, titre: "T2" }, { ...depart, contenu: "autre" });
    expect(fusion).toEqual({ conflit: false, changements: { titre: "T2" } });
  });

  it("signale un texte changé des deux côtés, mais pas deux changements identiques", () => {
    expect(fusionnerAvecServeur(depart, { ...depart, contenu: "a" }, { ...depart, contenu: "b" }).conflit).toBe(true);
    expect(fusionnerAvecServeur(depart, { ...depart, contenu: "a" }, { ...depart, contenu: "a" }).conflit).toBe(false);
  });

  it("couleur : le dernier choix gagne, sans conflit", () => {
    const fusion = fusionnerAvecServeur(depart, { ...depart, couleur: "sauge" }, { ...depart, couleur: "ciel" });
    expect(fusion).toEqual({ conflit: false, changements: { couleur: "sauge" } });
  });
});

describe("parseNoteInput : sauts de ligne", () => {
  it("compte un saut de ligne pour un caractère, comme le champ", () => {
    const lignes = LONGUEURS_NOTE.contenu / 2;
    const f = new FormData();
    f.set("titre", "T");
    f.set("type", "texte");
    // Ce que le navigateur envoie : 20 000 caractères à l'écran, 30 000 une fois en CR LF.
    f.set("contenu", "a\r\n".repeat(lignes - 1) + "aa");
    const res = parseNoteInput(f);
    expect(res.ok && res.value.contenu).toBe("a\n".repeat(lignes - 1) + "aa");
  });
});
