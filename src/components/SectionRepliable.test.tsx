import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { SectionRepliable } from "./SectionRepliable";

afterEach(cleanup);

describe("SectionRepliable", () => {
  it("est repliée par défaut, avec titre et compteur", () => {
    render(<SectionRepliable titre="Tâches terminées" compteur={3}>contenu</SectionRepliable>);
    const bouton = screen.getByRole("button", { name: /Tâches terminées \(3\)/ });
    expect(bouton.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByText("contenu")).toBeNull();
  });

  it("s'ouvre et se referme au clic", () => {
    render(<SectionRepliable titre="Titre">contenu</SectionRepliable>);
    const bouton = screen.getByRole("button", { name: "Titre" });
    fireEvent.click(bouton);
    expect(bouton.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByText("contenu")).toBeTruthy();
    expect(document.getElementById(bouton.getAttribute("aria-controls")!)).toBeTruthy();
  });

  it("peut démarrer ouverte et affiche la sous-entête même repliée", () => {
    render(
      <SectionRepliable titre="Titre" defautOuvert sousEntete={<button type="button">Action</button>}>
        contenu
      </SectionRepliable>
    );
    expect(screen.getByText("contenu")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Titre" }));
    expect(screen.getByRole("button", { name: "Action" })).toBeTruthy();
  });
});
