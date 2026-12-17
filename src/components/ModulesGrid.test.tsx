import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { DndContext } from "@dnd-kit/core";

import { ModulesGrid } from "./ModulesGrid";

const edit = vi.hoisted(() => ({ isEditing: false }));

vi.mock("@/lib/navigation/NavigationEditContext", () => ({
  useNavigationEdit: () => ({ ordreGrillePlus: ["/taches", "/courses"], isEditing: edit.isEditing }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => "/plus",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

afterEach(() => {
  cleanup();
  edit.isEditing = false;
});

function rendu() {
  return render(
    <DndContext>
      <ModulesGrid />
    </DndContext>,
  );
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
});
