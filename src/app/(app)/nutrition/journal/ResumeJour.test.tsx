import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { ResumeJour } from "./ResumeJour";

afterEach(cleanup);
const cible = { kcal: 2000, proteines: 100, glucides: 200, lipides: 60 };
const consomme = { kcal: 2600, proteines: 100, glucides: 300, lipides: 90 };

it("n'alerte pas un jour libre, comme Menus et le Bilan", () => {
  render(<ResumeJour consomme={consomme} cible={cible} jourLibre />);
  expect(screen.getByText("Jour libre : limite kcal suspendue")).toBeTruthy();
  expect(screen.queryByText(/au-dessus/)).toBeNull();
  expect(document.querySelector(".text-alert")).toBeNull();
});

it("signale toujours le dépassement un jour ordinaire", () => {
  render(<ResumeJour consomme={consomme} cible={cible} />);
  expect(screen.getByText(/600 kcal au-dessus/)).toBeTruthy();
});

it("ne signale jamais un dépassement de protéines", () => {
  render(<ResumeJour consomme={{ kcal: 1500, proteines: 180, glucides: 100, lipides: 40 }} cible={cible} />);
  expect(screen.getByText("180 / 100 g")).toHaveClass("text-ink-3");
  expect(document.querySelector(".text-alert, .text-warning")).toBeNull();
});
