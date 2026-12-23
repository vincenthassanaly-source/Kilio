import { describe, expect, it } from "vitest";
import { normalizeSearch } from "./normalize";

describe("normalizeSearch", () => {
  it("retire les accents et passe en minuscules", () => {
    expect(normalizeSearch("  Élève Été ")).toBe("eleve ete");
  });

  it("développe les ligatures pour que « oeuf » trouve « œuf »", () => {
    expect(normalizeSearch("Œuf")).toBe("oeuf");
    expect(normalizeSearch("cœur")).toBe(normalizeSearch("COEUR"));
    expect(normalizeSearch("Æther")).toBe("aether");
  });
});
