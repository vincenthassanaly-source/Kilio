import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { PlusEditBar } from "./PlusEditBar";

const exitEditing = vi.fn();
vi.mock("@/lib/navigation/NavigationEditContext", () => ({
  useNavigationEdit: () => ({ isEditing: true, enterEditing: vi.fn(), exitEditing }),
}));

afterEach(cleanup);

it("« Terminé » sort du mode édition et pose le focus sur la première tuile", () => {
  render(
    <>
      <PlusEditBar />
      <a data-nav-edit-tile href="/notes">Notes</a>
    </>
  );
  fireEvent.click(screen.getByRole("button", { name: "Terminé" }));
  expect(exitEditing).toHaveBeenCalledOnce();
  expect(document.activeElement).toBe(screen.getByRole("link", { name: "Notes" }));
});
