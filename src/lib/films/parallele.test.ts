import { describe, expect, it } from "vitest";
import { reglerEnParallele } from "./parallele";

describe("reglerEnParallele", () => {
  it("garde l'ordre, isole les échecs et respecte la limite", async () => {
    let enVol = 0;
    let maximum = 0;
    const r = await reglerEnParallele([5, 1, 3, 2, 4], 2, async (n) => {
      maximum = Math.max(maximum, ++enVol);
      await new Promise((fin) => setTimeout(fin, n));
      enVol--;
      if (n === 3) throw new Error("panne");
      return n * 10;
    });
    expect(r.map((x) => (x.status === "fulfilled" ? x.value : "échec"))).toEqual([50, 10, "échec", 20, 40]);
    expect(maximum).toBe(2);
  });

  it("accepte une liste vide", async () => {
    expect(await reglerEnParallele([], 5, async () => 1)).toEqual([]);
  });
});
