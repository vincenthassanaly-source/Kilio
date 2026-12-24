import { describe, expect, it } from "vitest";
import { fusionnerSaisie, resteApresAjout } from "./brouillon";
import { scoresVides, type ChampsIdee } from "./types";

const champs = (partiel: Partial<ChampsIdee> = {}): ChampsIdee => ({
  position: "Position", theme: null, conviction: "plutot", arguments_pour: "", arguments_contre: "", source: "", scores: scoresVides(), ...partiel,
});

describe("fusionnerSaisie", () => {
  it("garde les champs modifiés ici et prend le reste au serveur", () => {
    const saisie = champs({ arguments_pour: "ma saisie", scores: { ...scoresVides(), economique: 1 } });
    const fraiche = champs({ arguments_pour: "chat", arguments_contre: "objection", scores: { ...scoresVides(), ecologie: -2, economique: 2 } });
    expect(fusionnerSaisie(champs(), saisie, fraiche)).toEqual(
      champs({ arguments_pour: "ma saisie", arguments_contre: "objection", scores: { ...scoresVides(), economique: 1, ecologie: -2 } })
    );
  });

  it("garde un champ que j'ai vidé", () => {
    expect(fusionnerSaisie(champs({ source: "livre" }), champs(), champs({ source: "livre" })).source).toBe("");
  });
});

describe("resteApresAjout", () => {
  it("vide le champ, sauf ce qui a été tapé pendant l'envoi", () => {
    expect(resteApresAjout("Idée A", "Idée A")).toBe("");
    expect(resteApresAjout("Idée A et la suite", "Idée A")).toBe("et la suite");
    expect(resteApresAjout("Idée B", "Idée A")).toBe("Idée B");
  });
});
