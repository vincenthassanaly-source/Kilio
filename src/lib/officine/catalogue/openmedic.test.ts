import { describe, expect, it } from "vitest";
import { agregerBoitesOpenMedic } from "./openmedic";

describe("agregerBoitesOpenMedic", () => {
  it("additionne les boîtes par CIP13 sur toutes les lignes (âge, sexe, région…)", () => {
    const boites = agregerBoitesOpenMedic([
      "ATC1;CIP13;l_CIP13;age;sexe;BOITES;REM",
      "N;3400900000011;PARACETAMOL;20;1;120;50,5",
      "N;3400900000011;PARACETAMOL;40;2;80;40",
      "N;3400900000028;AUTRE;60;1;1 500;10",
    ]);
    expect(boites.get("3400900000011")).toBe(200);
    expect(boites.get("3400900000028")).toBe(1500);
  });

  it("repère les colonnes par leur nom, quel que soit l'ordre et la casse", () => {
    const boites = agregerBoitesOpenMedic(["boites,cip13", "5,3400900000011", "7,3400900000011"]);
    expect(boites.get("3400900000011")).toBe(12);
  });

  it("gère les guillemets, CRLF et décimales à la virgule", () => {
    const boites = agregerBoitesOpenMedic(['"CIP13";"BOITES"\r', '"3400900000011";"12,5"\r']);
    expect(boites.get("3400900000011")).toBe(12.5);
  });

  it("ignore les CIP13 invalides et les volumes nuls ou illisibles", () => {
    const boites = agregerBoitesOpenMedic(["CIP13;BOITES", "999;10", "3400900000011;0", "3400900000011;n.c.", "3400900000028;4", ""]);
    expect([...boites.keys()]).toEqual(["3400900000028"]);
  });

  it("refuse une en-tête sans les colonnes attendues", () => {
    expect(() => agregerBoitesOpenMedic(["COL1;COL2", "a;b"])).toThrow("CIP13 et BOITES");
  });
});
