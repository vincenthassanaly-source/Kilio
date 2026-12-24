import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { DndContext } from "@dnd-kit/core";

import { ModulesGrid } from "./ModulesGrid";

const edit = vi.hoisted(() => ({ isEditing: false, activeHref: null as string | null }));

vi.mock("@/lib/navigation/NavigationEditContext", () => ({
  useNavigationEdit: () => ({ ordreGrillePlus: ["/taches", "/courses"], isEditing: edit.isEditing, activeHref: edit.activeHref }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/plus",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  edit.isEditing = false;
  edit.activeHref = null;
});

const arbre = () => (
  <DndContext>
    <ModulesGrid />
  </DndContext>
);

function rendu() {
  return render(arbre());
}

describe("ModulesGrid", () => {
  it("mode normal : un seul arrêt de tabulation par tuile, le lien reste un lien", () => {
    const { container } = rendu();
    const liens = screen.getAllByRole("link");
    expect(liens.length).toBeGreaterThan(0);
    for (const l of liens) {
      expect(l.getAttribute("role")).toBeNull();
      expect(l.getAttribute("aria-roledescription")).toBeNull();
      expect(l.getAttribute("tabindex")).toBeNull();
    }
    expect(screen.queryAllByRole("button")).toHaveLength(0);
    expect(container.querySelectorAll("[tabindex]")).toHaveLength(0);
  });

  it("mode édition : poignée <button> distincte, en français, cible >= 44px", () => {
    edit.isEditing = true;
    rendu();
    const poignees = screen.getAllByRole("button");
    expect(poignees.length).toBe(screen.getAllByRole("link").length);
    for (const b of poignees) {
      expect(b.tagName).toBe("BUTTON");
      expect(b.getAttribute("aria-label")).toMatch(/^Réorganiser/);
      expect(b.className).toContain("h-11");
      expect(b.className).toContain("w-11");
      expect(b.closest("a")).toBeNull();
    }
    for (const l of screen.getAllByRole("link")) expect(l.getAttribute("role")).toBeNull();
  });

  it("tuile saisie au doigt : le défilement est retenu ; sinon il reste libre", () => {
    const { rerender } = rendu();
    // fireEvent renvoie false quand preventDefault a été appelé.
    expect(fireEvent.touchMove(screen.getAllByRole("link")[0])).toBe(true);
    edit.activeHref = "/taches";
    rerender(arbre());
    expect(fireEvent.touchMove(screen.getAllByRole("link")[0])).toBe(false);
    edit.activeHref = null;
    rerender(arbre());
    expect(fireEvent.touchMove(screen.getAllByRole("link")[0])).toBe(true);
  });

  it("sortie du mode édition : la poignée rend le focus au lien de sa tuile", () => {
    edit.isEditing = true;
    const { rerender } = rendu();
    screen.getAllByRole("button")[1].focus();
    edit.isEditing = false;
    rerender(arbre());
    expect(document.activeElement).toBe(screen.getAllByRole("link")[1]);
  });
});
