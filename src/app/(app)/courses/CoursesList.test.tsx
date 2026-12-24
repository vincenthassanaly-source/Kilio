import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lireCourses } from "@/lib/courses/attente";
import { queryKeys } from "@/lib/query/keys";
import { CoursesList } from "./CoursesList";

vi.mock("@/lib/offline/queue", () => ({ enqueueAction: vi.fn() }));
vi.mock("@/app/actions/courses", () => ({
  toggleCourseItem: vi.fn(),
  deleteCourseItem: vi.fn(),
  updateCourseItem: vi.fn(),
  deleteCourseItems: vi.fn(),
  restoreCourseItems: vi.fn(),
}));
vi.mock("@/lib/courses/attente", () => ({ lireCourses: vi.fn() }));

function monter(preparer?: (qc: QueryClient) => void) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  preparer?.(qc);
  render(
    <QueryClientProvider client={qc}>
      <CoursesList />
    </QueryClientProvider>
  );
}

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
});

describe("CoursesList : états", () => {
  it("hors ligne sans données, attend le réseau au lieu d'annoncer une liste vide", () => {
    onlineManager.setOnline(false);
    monter();
    expect(screen.getByRole("status")).toHaveTextContent("Pas de connexion.");
    expect(screen.queryByText(/Aucun article/)).toBeNull();
  });

  it("actualisation en échec : garde la liste, le dit et propose de réessayer", async () => {
    vi.mocked(lireCourses).mockRejectedValue(new Error("panne"));
    monter((qc) =>
      qc.setQueryData(
        queryKeys.courses,
        [{ id: "a", libelle: "Lait", coche: false, termine_le: null, created_at: "2026-12-20", updated_at: "2026-12-20" }],
        { updatedAt: 1 }
      )
    );
    expect(await screen.findByRole("button", { name: "Réessayer" })).toBeInTheDocument();
    expect(screen.getByText("Lait")).toBeInTheDocument();
  });
});
