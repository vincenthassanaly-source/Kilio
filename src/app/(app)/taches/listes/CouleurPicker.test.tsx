import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { CouleurPicker } from "./CouleurPicker";

afterEach(() => cleanup());

describe("CouleurPicker", () => {
  it("garde une cible tactile de 44 px par pastille (28 px visuels), sans chevauchement", () => {
    render(<CouleurPicker />);
    const radios = screen.getAllByRole("radio");
    expect(radios.length).toBeGreaterThan(1);
    for (const r of radios) {
      expect(r.className).toContain("h-11");
      expect(r.className).toContain("w-11");
      // La cible vient de la taille du bouton lui-même : pas d'extension after:
      // qui ferait se chevaucher les voisines.
      expect(r.className).not.toContain("after:");
    }
    const visuel = radios[1].firstElementChild as HTMLElement;
    expect(visuel.className).toContain("h-7");
  });
});
