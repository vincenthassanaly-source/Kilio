import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { deleteCourseItems, restoreCourseItems } from "@/app/actions/courses";
import { ArchivedCoursesSection } from "./ArchivedCoursesSection";

vi.mock("@/app/actions/courses", () => ({
  toggleCourseItem: vi.fn(),
  deleteCourseItem: vi.fn(),
  deleteCourseItems: vi.fn().mockResolvedValue(undefined),
  updateCourseItem: vi.fn(),
  getCoursesItems: vi.fn(),
  createCourseItem: vi.fn(),
  ajouterArticlesCourses: vi.fn(),
  restoreCourseItems: vi.fn().mockResolvedValue(undefined),
}));

const items = [
  { id: "a", libelle: "Lait", coche: true, created_at: "2026-11-12T10:00:00Z", termine_le: "2026-11-12T11:00:00Z", updated_at: "2026-11-12T11:00:00Z" },
] as never;

afterEach(() => {
  cleanup();
  for (const t of [...getToasts()]) dismissToast(t.id);
  vi.clearAllMocks();
});

describe("ArchivedCoursesSection", () => {
  it("la suppression en masse propose « Annuler » qui restaure les mêmes articles", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ArchivedCoursesSection items={items} />
      </QueryClientProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "Supprimer les articles pris" }));
    await waitFor(() => expect(deleteCourseItems).toHaveBeenCalledWith(["a"]));
    await waitFor(() => expect(getToasts().find((t) => t.action)?.text).toBe("1 article supprimé"));
    getToasts().find((t) => t.action)?.action?.onAction();
    await waitFor(() => expect(restoreCourseItems).toHaveBeenCalled());
  });
});
