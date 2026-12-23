import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Tables } from "@/lib/supabase/types";

vi.mock("@/app/actions/recettes", () => ({ createRecette: vi.fn(), updateRecette: vi.fn() }));

import { updateRecette } from "@/app/actions/recettes";
import { RecetteForm } from "./RecetteForm";

const recette = (champs: object) =>
  ({ id: "r1", nom: "Curry", source: "hellofresh", portions: 2, description: null, ustensiles: null, ...champs }) as unknown as Tables<"recettes">;

const volet = () => screen.queryByRole("button", { name: "Valeurs nutritionnelles (si imprimées)" });

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

async function enregistrer() {
  vi.mocked(updateRecette).mockResolvedValue({ error: null });
  fireEvent.click(screen.getByRole("button", { name: "Enregistrer" }));
  await waitFor(() => expect(updateRecette).toHaveBeenCalled());
  return vi.mocked(updateRecette).mock.calls[0][1];
}

describe("RecetteForm : valeurs nutritionnelles", () => {
  it("volet replié : les valeurs partent quand même (sinon elles seraient effacées)", async () => {
    render(<RecetteForm recette={recette({ kcal_portion: 650, sel_100g: 0.4 })} />);
    fireEvent.click(volet()!);
    expect(volet()).toHaveAttribute("aria-expanded", "false");
    const envoye = await enregistrer();
    expect(envoye.get("kcal_portion")).toBe("650");
    expect(envoye.get("sel_100g")).toBe("0.4");
  });

  it("valeurs sans kcal par portion : volet ouvert et valeurs conservées", async () => {
    render(<RecetteForm recette={recette({ kcal_100g: 120 })} />);
    expect(volet()).toHaveAttribute("aria-expanded", "true");
    expect((await enregistrer()).get("kcal_100g")).toBe("120");
  });

  it("recette « Manuel » qui porte des valeurs : elles restent visibles et envoyées", async () => {
    render(<RecetteForm recette={recette({ source: "manuel", kcal_portion: 480 })} />);
    expect(volet()).not.toBeNull();
    expect((await enregistrer()).get("kcal_portion")).toBe("480");
  });

  it("recette « Manuel » sans valeur : pas de volet", () => {
    render(<RecetteForm recette={recette({ source: "manuel" })} />);
    expect(volet()).toBeNull();
  });
});
