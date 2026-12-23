import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AddCollectionToggle } from "./AddCollectionToggle";

vi.mock("@/app/actions/collections", () => ({ createCollection: vi.fn(async () => ({ error: "La collection n'a pas pu être créée. Réessaie." })) }));
afterEach(cleanup);

it("garde le nom tapé quand le serveur refuse, et l'erreur s'efface à la correction", async () => {
  render(<AddCollectionToggle />);
  await userEvent.click(screen.getByRole("button", { name: /Ajouter une collection/ }));
  const champ = (await screen.findByLabelText("Nom de la collection")) as HTMLInputElement;
  await userEvent.type(champ, "Balcon");
  await userEvent.click(screen.getByRole("button", { name: "Ajouter" }));
  await screen.findByRole("alert");
  expect(champ.value).toBe("Balcon");
  await userEvent.type(champ, "s");
  expect(screen.queryByRole("alert")).toBeNull();
});
