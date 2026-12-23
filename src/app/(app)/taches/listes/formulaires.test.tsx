import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/taches", () => ({ createListe: vi.fn(), updateListe: vi.fn(), createTag: vi.fn(), updateTag: vi.fn() }));

import { createListe, createTag } from "@/app/actions/taches";
import { AddListeForm } from "./AddListeForm";
import { AddTagForm } from "./AddTagForm";

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe.each([
  ["liste", AddListeForm, createListe],
  ["tag", AddTagForm, createTag],
] as const)("formulaire de %s", (_nom, Formulaire, action) => {
  function envoyer() {
    const onDone = vi.fn();
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Formulaire onDone={onDone} />
      </QueryClientProvider>
    );
    const champ = screen.getByLabelText("Nom") as HTMLInputElement;
    expect(document.activeElement).toBe(champ);
    fireEvent.change(champ, { target: { value: "Jardin" } });
    fireEvent.click(screen.getByRole("button", { name: "Ajouter" }));
    return { champ, onDone };
  }

  it("coupure réseau : message sous le formulaire, saisie conservée, pas de page d'erreur", async () => {
    vi.mocked(action).mockRejectedValue(new TypeError("Failed to fetch"));
    const { champ, onDone } = envoyer();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Connexion impossible/);
    expect(champ.value).toBe("Jardin");
    expect(onDone).not.toHaveBeenCalled();
  });

  it("panne du serveur : message et saisie conservée", async () => {
    vi.mocked(action).mockRejectedValue(new Error("boom"));
    const { champ } = envoyer();
    expect((await screen.findByRole("alert")).textContent).toMatch(/Le serveur a rencontré une erreur/);
    expect(champ.value).toBe("Jardin");
  });
});
