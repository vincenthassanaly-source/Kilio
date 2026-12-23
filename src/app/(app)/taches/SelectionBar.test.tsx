import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { reafficherTaches } from "@/lib/taches/masquees";
import { makeTache } from "@/test/fixtures";

vi.mock("@/app/actions/taches", () => ({
  deleteTache: vi.fn(),
  deplacerTaches: vi.fn(),
  reporterTaches: vi.fn(),
  restaurerTaches: vi.fn(),
  supprimerTaches: vi.fn(),
}));
vi.mock("@/lib/offline/queue", () => ({
  enqueueAction: vi.fn(),
  isNetworkError: (err: unknown) => err instanceof Error && /failed to fetch/i.test(err.message),
}));

import { supprimerTaches } from "@/app/actions/taches";
import { enqueueAction } from "@/lib/offline/queue";
import { SelectionBar } from "./SelectionBar";

const TACHES = ["a", "b", "c"].map((id) => makeTache({ id, titre: id }));

function monter(ids: string[], toutesLesIds = ["a", "b"]) {
  const props = { onToutSelectionner: vi.fn(), onDone: vi.fn() };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SelectionBar ids={new Set(ids)} taches={TACHES} listes={[]} toutesLesIds={toutesLesIds} {...props} />
    </QueryClientProvider>
  );
  return props;
}

async function supprimerEtAttendre() {
  fireEvent.click(screen.getByRole("button", { name: "Supprimer" }));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(6100);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const t of [...getToasts()]) dismissToast(t.id);
  reafficherTaches(["a", "b"]);
});

describe("SelectionBar", () => {
  it("hors ligne, la suppression groupée part en file, une entrée par tâche", async () => {
    vi.mocked(supprimerTaches).mockRejectedValue(new TypeError("Failed to fetch"));
    monter(["a", "b"]);
    await supprimerEtAttendre();
    expect(vi.mocked(enqueueAction).mock.calls).toEqual([
      ["taches", "deleteTache", ["a"]],
      ["taches", "deleteTache", ["b"]],
    ]);
    expect(getToasts().some((t) => t.tone === "error")).toBe(false);
  });

  it("un refus du serveur s'affiche et rien ne part en file", async () => {
    vi.mocked(supprimerTaches).mockResolvedValue({ ok: false, error: "Refusé." });
    monter(["a", "b"]);
    await supprimerEtAttendre();
    expect(enqueueAction).not.toHaveBeenCalled();
    expect(getToasts().some((t) => t.tone === "error" && t.text === "Refusé.")).toBe(true);
  });

  it("« Tout sélectionner » reste proposé tant qu'une tâche active manque, et garde les terminées choisies", () => {
    // « c » est terminée : deux choisies pour deux actives, mais « b » manque.
    const { onToutSelectionner } = monter(["a", "c"]);
    fireEvent.click(screen.getByRole("button", { name: "Tout sélectionner" }));
    expect(onToutSelectionner).toHaveBeenCalledWith(["a", "c", "b"]);
  });

  it("sélection vide : ni actions, ni choix de report grisés", () => {
    monter([]);
    expect(screen.queryByRole("button", { name: "Reporter" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Reporter à" })).toBeNull();
  });
});
