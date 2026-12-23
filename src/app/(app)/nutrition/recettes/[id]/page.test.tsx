import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Row = Record<string, unknown>;
const ID = "11111111-1111-4111-8111-111111111111";
const db: { recettes: Row | null; libres: Row[]; etapes: Row[]; liens: Row[]; panne: string | null } = {
  recettes: null,
  libres: [],
  etapes: [],
  liens: [],
  panne: null,
};

vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("notFound");
  },
}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      const result = () => {
        if (table === db.panne) return { data: null, error: { message: "panne" } };
        if (table === "recettes") return { data: db.recettes };
        if (table === "recette_ingredients") return { data: db.liens };
        if (table === "recette_ingredients_libres") return { data: db.libres };
        if (table === "recette_etapes") return { data: db.etapes };
        return { data: [] };
      };
      const chain: Record<string, unknown> = {};
      chain.select = () => chain;
      chain.eq = () => chain;
      chain.order = () => Promise.resolve(result());
      chain.maybeSingle = () => Promise.resolve(result());
      // Comptes de repas : la requête est attendue sans `.order()`.
      chain.then = (ok: (v: unknown) => unknown) => Promise.resolve(result()).then(ok);
      return chain;
    },
  }),
}));
vi.mock("./RecetteHeader", () => ({ RecetteHeader: () => null }));
vi.mock("./SynchroCatalogue", () => ({ SynchroCatalogue: () => null }));
vi.mock("./RecetteMacros", () => ({ RecetteMacros: () => null }));
vi.mock("./IngredientManager", () => ({
  IngredientManager: ({ hideEmptyMessage }: { hideEmptyMessage?: boolean }) => (
    <div data-testid="liens">{hideEmptyMessage ? "" : "Aucun ingrédient pour l'instant."}</div>
  ),
}));
vi.mock("./IngredientsLibresManager", () => ({
  IngredientsLibresManager: () => <div data-testid="libres" />,
}));
vi.mock("./EtapesManager", () => ({ EtapesManager: () => <div data-testid="etapes" /> }));

import RecetteDetailPage from "./page";

async function renderPage(id = ID) {
  const ui = await RecetteDetailPage({ params: Promise.resolve({ id }) });
  render(ui);
}

const base = { id: ID, nom: "R", portions: 2, temps_prepa_min: null };

afterEach(cleanup);

beforeEach(() => {
  db.recettes = null;
  db.libres = [];
  db.etapes = [];
  db.liens = [];
  db.panne = null;
});

describe("RecetteDetailPage", () => {
  it("manuel avec libres, étapes, ustensiles : tout s'affiche, sans message vide", async () => {
    db.recettes = { ...base, source: "manuel", ustensiles: ["Fouet", "Bol"] };
    db.libres = [{ id: "1", nom: "Œufs", quantite: "4", ordre: 1 }];
    db.etapes = [{ id: "1", ordre: 1, titre: "t", consigne: "c", astuce: null }];
    await renderPage();
    expect(screen.getByText("Ustensiles")).toBeTruthy();
    expect(screen.getByText("Fouet")).toBeTruthy();
    expect(screen.getByTestId("libres")).toBeTruthy();
    expect(screen.getByTestId("etapes")).toBeTruthy();
    expect(screen.queryByText("Aucun ingrédient pour l'instant.")).toBeNull();
  });

  it("manuel sans libres ni étapes ni ustensiles : pas de section vide, message conservé", async () => {
    db.recettes = { ...base, source: "manuel", ustensiles: null };
    await renderPage();
    expect(screen.queryByText("Ustensiles")).toBeNull();
    expect(screen.queryByText("Étapes")).toBeNull();
    expect(screen.queryByTestId("libres")).toBeNull();
    expect(screen.getByText("Aucun ingrédient pour l'instant.")).toBeTruthy();
  });

  it("hellofresh : comportement inchangé (libres + étapes toujours rendus, pas de liens)", async () => {
    db.recettes = { ...base, source: "hellofresh", ustensiles: ["Poêle"] };
    await renderPage();
    expect(screen.getByText("Poêle")).toBeTruthy();
    expect(screen.getByTestId("libres")).toBeTruthy();
    expect(screen.getByTestId("etapes")).toBeTruthy();
    expect(screen.queryByTestId("liens")).toBeNull();
  });

  it("manuel sans étape : un bouton ouvre la section pour en ajouter", async () => {
    db.recettes = { ...base, source: "manuel", ustensiles: null };
    await renderPage();
    fireEvent.click(screen.getByRole("button", { name: "Ajouter des étapes" }));
    expect(screen.getByRole("heading", { name: "Étapes" })).toHaveFocus();
    expect(screen.getByTestId("etapes")).toBeTruthy();
  });

  it("identifiant illisible ou recette absente : introuvable", async () => {
    await expect(renderPage("abc")).rejects.toThrow("notFound");
    await expect(renderPage()).rejects.toThrow("notFound");
  });

  it.each(["recettes", "recette_ingredients", "aliments"])(
    "panne de lecture (%s) : une erreur, pas « introuvable » ni une recette vide",
    async (table) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      db.recettes = { ...base, source: "manuel", ustensiles: null };
      db.panne = table;
      await expect(renderPage()).rejects.toThrow("Recette illisible");
    }
  );
});
