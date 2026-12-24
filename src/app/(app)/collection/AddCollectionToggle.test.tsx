import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddCollectionToggle } from "./AddCollectionToggle";

const { createCollection } = vi.hoisted(() => ({ createCollection: vi.fn() }));
vi.mock("@/app/actions/collections", () => ({ createCollection }));

afterEach(() => {
  cleanup();
  createCollection.mockReset();
});

async function ouvrir() {
  const user = userEvent.setup();
  const onSaved = vi.fn();
  render(<AddCollectionToggle onSaved={onSaved} />);
  await user.click(screen.getByRole("button", { name: /Ajouter une collection/ }));
  return { user, onSaved, champ: await screen.findByLabelText("Nom de la collection") };
}

it("coupure réseau : message, nom conservé, et nouvel essai sous le même identifiant", async () => {
  createCollection.mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ error: null });
  const { user, onSaved, champ } = await ouvrir();

  await user.type(champ, "Voyage");
  await user.click(screen.getByRole("button", { name: "Ajouter" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Pas de connexion");
  expect(champ).toHaveValue("Voyage");

  await user.click(screen.getByRole("button", { name: "Ajouter" }));
  await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
  const [premier, second] = createCollection.mock.calls.map(([, f]) => (f as FormData).get("id"));
  expect(premier).toBeTruthy();
  expect(second).toBe(premier);
});

it("un nom modifié entre deux essais est une autre collection", async () => {
  createCollection.mockResolvedValue({ error: "La collection n'a pas pu être créée. Réessaie." });
  const { user, champ } = await ouvrir();
  await user.type(champ, "Voyage");
  await user.click(screen.getByRole("button", { name: "Ajouter" }));
  await user.type(champ, "s");
  await user.click(screen.getByRole("button", { name: "Ajouter" }));
  const [premier, second] = createCollection.mock.calls.map(([, f]) => (f as FormData).get("id"));
  expect(second).not.toBe(premier);
});

it("« Annuler » rend le focus à la carte d'ajout", async () => {
  const { user } = await ouvrir();
  await user.click(screen.getByRole("button", { name: "Annuler" }));
  await waitFor(() => expect(screen.getByRole("button", { name: /Ajouter une collection/ })).toHaveFocus());
});
