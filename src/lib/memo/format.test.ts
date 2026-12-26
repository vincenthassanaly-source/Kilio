import { expect, it } from "vitest";
import { dateDeCopie } from "./format";

it("date de la copie locale à l'heure de Paris, rien si elle est illisible", () => {
  expect(dateDeCopie("2026-12-24T08:05:00Z")).toBe("24 décembre à 09:05");
  expect(dateDeCopie("")).toBeNull();
});
