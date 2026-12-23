import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/recette-ingredients-libres", () => ({
  addIngredientLibre: vi.fn(),
  removeIngredientLibre: vi.fn(),
  updateIngredientLibre: vi.fn(),
}));

import { updateIngredientLibre } from "@/app/actions/recette-ingredients-libres";
import { IngredientsLibresManager } from "./IngredientsLibresManager";

const sel = (quantite: string) => [{ id: "l1", nom: "Sel", quantite }] as never;
const modifier = () => screen.getByRole("button", { name: "Modifier « Sel »" });
const champ = () => screen.getByLabelText("Quantité de « Sel »");

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("Édition d'une ligne de recette", () => {
  it("« Modifier » ouvre les champs sans rien envoyer, et y place le focus", async () => {
    render(<IngredientsLibresManager recetteId="r1" ingredients={sel("1 pincée")} />);
    await userEvent.click(modifier());
    expect(screen.getByLabelText("Nom de l'ingrédient « Sel »")).toHaveFocus();
    expect(updateIngredientLibre).not.toHaveBeenCalled();
  });

  it("Entrée enregistre, puis le focus revient sur « Modifier »", async () => {
    vi.mocked(updateIngredientLibre).mockResolvedValue({ ok: true, data: undefined } as never);
    render(<IngredientsLibresManager recetteId="r1" ingredients={sel("1 pincée")} />);
    await userEvent.click(modifier());
    await userEvent.clear(champ());
    await userEvent.type(champ(), "2 pincées{Enter}");
    expect(updateIngredientLibre).toHaveBeenCalledWith("l1", "r1", "Sel", "2 pincées");
    await waitFor(() => expect(modifier()).toHaveFocus());
  });

  it("garde la saisie et dit l'erreur quand l'enregistrement échoue", async () => {
    vi.mocked(updateIngredientLibre).mockResolvedValue({ ok: false, error: "Réessaie." } as never);
    render(<IngredientsLibresManager recetteId="r1" ingredients={sel("1 pincée")} />);
    await userEvent.click(modifier());
    await userEvent.type(champ(), " fine{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent("Réessaie.");
    expect(champ()).toHaveValue("1 pincée fine");
  });

  it("rouvre avec la valeur à jour après un rafraîchissement de la page", async () => {
    const { rerender } = render(<IngredientsLibresManager recetteId="r1" ingredients={sel("1 pincée")} />);
    rerender(<IngredientsLibresManager recetteId="r1" ingredients={sel("5 g")} />);
    await userEvent.click(modifier());
    expect(champ()).toHaveValue("5 g");
  });
});
