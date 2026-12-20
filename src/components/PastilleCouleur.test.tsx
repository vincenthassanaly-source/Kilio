import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PastilleCouleur } from "./PastilleCouleur";

describe("PastilleCouleur", () => {
  it("rend un point décoratif de la couleur donnée", () => {
    const { container } = render(<PastilleCouleur couleur="#00794d" className="h-[9px] w-[9px]" />);
    const el = container.firstElementChild as HTMLElement;
    expect(el.getAttribute("aria-hidden")).toBe("true");
    expect(el.style.backgroundColor).toBe("rgb(0, 121, 77)");
    expect(el.className).toContain("rounded-full");
    expect(el.className).toContain("h-[9px]");
  });

  it("accepte une variable CSS et une taille par défaut", () => {
    const { container } = render(<PastilleCouleur couleur="var(--ink-3)" />);
    const el = container.firstElementChild as HTMLElement;
    expect(el.style.backgroundColor).toBe("var(--ink-3)");
    expect(el.className).toContain("h-3 w-3");
  });
});
