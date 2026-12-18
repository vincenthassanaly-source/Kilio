import { describe, expect, it } from "vitest";
import { MAX_TACHES_GROUPEES, idsValides } from "./selection";

const A = "11111111-1111-4111-8111-111111111111";

describe("idsValides", () => {
  it("dédoublonne", () => expect(idsValides([A, A])).toEqual([A]));
  it("refuse vide, invalide ou trop grand", () => {
    expect(idsValides([])).toBeNull();
    expect(idsValides([A, "x"])).toBeNull();
    const trop = Array.from({ length: MAX_TACHES_GROUPEES + 1 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
    expect(idsValides(trop)).toBeNull();
  });
});
