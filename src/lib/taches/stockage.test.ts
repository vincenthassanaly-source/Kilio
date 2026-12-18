import { describe, expect, it } from "vitest";
import { enLots, extraireCheminStorage } from "./stockage";

describe("extraireCheminStorage", () => {
  it("extrait le chemin après le nom du bucket", () => {
    expect(extraireCheminStorage("https://x.test/storage/v1/object/public/tache-images/t1/a.jpg")).toBe("t1/a.jpg");
  });
  it("renvoie null hors bucket", () => {
    expect(extraireCheminStorage("https://x.test/autre/a.jpg")).toBeNull();
  });
});

describe("enLots", () => {
  it("découpe par lots de 100 par défaut", () => {
    const lots = enLots(Array.from({ length: 250 }, (_, i) => i));
    expect(lots.map((l) => l.length)).toEqual([100, 100, 50]);
  });
  it("renvoie [] pour une liste vide", () => {
    expect(enLots([])).toEqual([]);
  });
});
