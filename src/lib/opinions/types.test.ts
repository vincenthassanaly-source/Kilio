import { expect, it } from "vitest";
import { AXES, libelleScore } from "./types";

it("libelleScore : « État » garde sa majuscule, les autres pôles passent en minuscules", () => {
  expect(libelleScore(AXES[0], -2)).toBe("Fortement État");
  expect(libelleScore(AXES[0], 1)).toBe("Plutôt marché");
});
