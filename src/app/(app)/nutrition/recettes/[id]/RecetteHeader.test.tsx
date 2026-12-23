import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { reafficherElement } from "@/lib/actions/elementsMasques";
import type { Tables } from "@/lib/supabase/types";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/actions/recettes", () => ({ deleteRecette: vi.fn() }));
vi.mock("../RecetteForm", () => ({ RecetteForm: () => null }));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));

import { deleteRecette } from "@/app/actions/recettes";
import { RecetteHeader } from "./RecetteHeader";

const RECETTE = {
  id: "rec-1",
  nom: "Curry",
  source: "manuel",
  temps_prepa_min: 20,
  portions: 2,
  description: null,
} as unknown as Tables<"recettes">;

let client: QueryClient;

function supprimer(repas: { nbCarnet?: number; nbMenus?: number } = {}) {
  render(
    <QueryClientProvider client={client}>
      <RecetteHeader recette={RECETTE} {...repas} />
    </QueryClientProvider>
  );
  // « Supprimer » est rangé dans le menu « … » de l'en-tête.
  fireEvent.click(screen.getByRole("button", { name: "Actions de la recette « Curry »" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Supprimer" }));
}

beforeEach(() => {
  vi.useFakeTimers();
  client = new QueryClient();
  vi.mocked(deleteRecette).mockResolvedValue(undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const t of [...getToasts()]) dismissToast(t.id);
  reafficherElement("recette", "rec-1");
  vi.clearAllMocks();
});

describe("RecetteHeader : suppression avec annulation différée", () => {
  it("renvoie à la liste tout de suite, sans confirmation ni appel serveur", () => {
    supprimer();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(push).toHaveBeenCalledWith("/nutrition/recettes");
    expect(deleteRecette).not.toHaveBeenCalled();
    expect(getToasts().find((t) => t.action)?.text).toBe("Recette « Curry » supprimée");
  });

  it("« Annuler » n'appelle jamais le serveur", async () => {
    supprimer();
    act(() => getToasts().find((t) => t.action)?.action?.onAction());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(deleteRecette).not.toHaveBeenCalled();
  });

  it("annonce les repas du Carnet et des Menus qui partent avec la recette", () => {
    supprimer({ nbCarnet: 3, nbMenus: 1 });
    expect(getToasts().find((t) => t.action)?.text).toBe(
      "Recette « Curry » supprimée, avec 3 repas du Carnet et 1 des Menus"
    );
  });

  it("supprime la recette après le délai et périme le catalogue d'ajout de repas", async () => {
    client.setQueryData(queryKeys.catalogueJournal, { items: [], recents: [] });
    supprimer();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6100);
    });
    expect(deleteRecette).toHaveBeenCalledWith("rec-1");
    expect(client.getQueryState(queryKeys.catalogueJournal)?.isInvalidated).toBe(true);
  });
});
