import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Modal } from "./Modal";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("Modal", () => {
  it("un double tap sur « Fermer » (ou Échap juste après) ne ferme qu'une fois", () => {
    const heure = vi.spyOn(performance, "now").mockReturnValue(1000);
    const onClose = vi.fn();
    render(<Modal title="Titre" onClose={onClose}>contenu</Modal>);
    const bouton = screen.getByRole("button", { name: "Fermer" });
    fireEvent.click(bouton);
    fireEvent.click(bouton);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Pas fermée finalement (saisie en cours…) : le bouton remarche ensuite.
    heure.mockReturnValue(2000);
    fireEvent.click(bouton);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
