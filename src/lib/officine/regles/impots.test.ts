import { describe, expect, it } from "vitest";
import { impotSurLesSocietes } from "./impots";

const DATE = "2027-12-31";

describe("impotSurLesSocietes", () => {
  it("ne taxe pas un résultat nul ou négatif", () => {
    expect(impotSurLesSocietes(0, DATE)).toBe(0);
    expect(impotSurLesSocietes(-1000000, DATE)).toBe(0);
  });

  it("applique 15 % jusqu'à 42 500 €", () => {
    expect(impotSurLesSocietes(100, DATE)).toBe(15);
    expect(impotSurLesSocietes(4250000, DATE)).toBe(637500);
  });

  it("applique 25 % sur la part au-delà", () => {
    // 100 000 € : 42 500 × 15 % + 57 500 × 25 % = 6 375 + 14 375 = 20 750 €
    expect(impotSurLesSocietes(10000000, DATE)).toBe(2075000);
  });

  it("refuse une valeur non finie", () => {
    expect(() => impotSurLesSocietes(Number.NaN, DATE)).toThrow(RangeError);
  });
});
