import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { AddCardToggle } from "./AddCardToggle";
import { Modal } from "./Modal";

function FormulaireAvecFeuille() {
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      <input aria-label="Nom" />
      <input aria-label="Suggestions" onKeyDown={(e) => e.key === "Escape" && e.preventDefault()} />
      <button type="button" onClick={() => setOuvert(true)}>
        Choisir
      </button>
      {ouvert && (
        <Modal title="Choix" onClose={() => setOuvert(false)}>
          <input aria-label="Dans la feuille" />
        </Modal>
      )}
    </>
  );
}

const rendre = () =>
  render(
    <AddCardToggle titre="Ajouter une note" sousTitre="Une note libre">
      {() => <FormulaireAvecFeuille />}
    </AddCardToggle>
  );

describe("AddCardToggle", () => {
  afterEach(cleanup);

  it("Échap referme la carte et rend le focus au bouton « Ajouter »", async () => {
    rendre();
    await userEvent.click(screen.getByRole("button", { name: /Ajouter une note/ }));
    await userEvent.click(await screen.findByLabelText("Nom"));
    await userEvent.keyboard("{Escape}");
    const bouton = await screen.findByRole("button", { name: /Ajouter une note/ });
    expect(screen.queryByLabelText("Nom")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(bouton));
  });

  it("un Échap déjà traité par un champ (liste de suggestions) ne referme pas la carte", async () => {
    rendre();
    await userEvent.click(screen.getByRole("button", { name: /Ajouter une note/ }));
    await userEvent.click(await screen.findByLabelText("Suggestions"));
    await userEvent.keyboard("{Escape}");
    expect(screen.getByLabelText("Nom")).toBeTruthy();
  });

  it("Échap dans une feuille ouverte depuis la carte ne ferme que la feuille", async () => {
    rendre();
    await userEvent.click(screen.getByRole("button", { name: /Ajouter une note/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Choisir" }));
    // Signal lu par globals.css : les toasts passent en haut, hors des boutons de la feuille.
    expect(document.documentElement.dataset.feuille).toBe("");
    await userEvent.click(screen.getByLabelText("Dans la feuille"));
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(document.documentElement.dataset.feuille).toBeUndefined();
    expect(screen.getByLabelText("Nom")).toBeTruthy();
  });
});
