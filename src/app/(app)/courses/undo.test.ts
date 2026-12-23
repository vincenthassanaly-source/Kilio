import { afterEach, describe, expect, it, vi } from "vitest";
import { QueryClient } from "@tanstack/react-query";
import { restoreCourseItems } from "@/app/actions/courses";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { enqueueAction } from "@/lib/offline/queue";
import { queryKeys } from "@/lib/query/keys";
import { restaurerArticlesCourses } from "./undo";

vi.mock("@/app/actions/courses", () => ({ restoreCourseItems: vi.fn(async () => {}), toggleCourseItem: vi.fn() }));
vi.mock("@/lib/offline/queue", () => ({ enqueueAction: vi.fn() }));
vi.mock("@/lib/offline/perimees", () => ({ oublierActionsPerimees: vi.fn() }));

const lait = { id: "a", libelle: "Lait", coche: false, created_at: "2026-12-20T10:00:00Z", termine_le: null };

afterEach(() => {
  for (const t of [...getToasts()]) dismissToast(t.id);
});

describe("restaurerArticlesCourses", () => {
  it("une relecture partie avant « Annuler » n'efface pas l'article restauré", async () => {
    const qc = new QueryClient();
    qc.setQueryData(queryKeys.courses, []);
    let repondre: (v: unknown[]) => void = () => {};
    void qc.fetchQuery({ queryKey: queryKeys.courses, queryFn: () => new Promise((ok) => (repondre = ok)) }).catch(() => {});
    await Promise.resolve();
    const fin = restaurerArticlesCourses(qc, [lait]);
    repondre([]);
    await fin;
    expect(qc.getQueryData(queryKeys.courses)).toMatchObject([{ id: "a" }]);
  });

  it("dit que l'annulation a échoué si la file est indisponible", async () => {
    vi.mocked(restoreCourseItems).mockRejectedValueOnce(new Error("Failed to fetch"));
    vi.mocked(enqueueAction).mockRejectedValueOnce(new Error("IndexedDB indisponible"));
    await restaurerArticlesCourses(new QueryClient(), [lait]);
    expect(getToasts().map((t) => t.text)).toEqual(["Impossible d'annuler la suppression."]);
  });
});
