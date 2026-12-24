import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dismissToast, getToasts } from "@/components/toast/toast-store";
import { reafficherElement } from "@/lib/actions/elementsMasques";

vi.mock("@/app/actions/documents-categories", () => ({
  creerCategorie: vi.fn(),
  fusionnerCategories: vi.fn(),
  renommerCategorie: vi.fn(),
  supprimerCategorie: vi.fn(),
}));

import { fusionnerCategories, renommerCategorie, supprimerCategorie } from "@/app/actions/documents-categories";
import { CategoriesManager } from "./CategoriesManager";

const CATEGORIES = [
  { id: "c1", nom: "Banque", nb: 3 },
  { id: "c2", nom: "Santé", nb: 0 },
] as never;

function ouvrirMenu(nom: string, action: string) {
  fireEvent.click(screen.getByRole("button", { name: `Actions pour « ${nom} »` }));
  fireEvent.click(screen.getByRole("menuitem", { name: action }));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(supprimerCategorie).mockResolvedValue({ ok: true, data: undefined } as never);
  render(<CategoriesManager categories={CATEGORIES} />);
  // « Supprimer » vit dans le menu « … » de la ligne.
  fireEvent.click(screen.getByRole("button", { name: "Actions pour « Banque »" }));
  fireEvent.click(screen.getByRole("menuitem", { name: "Supprimer" }));
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  for (const t of [...getToasts()]) dismissToast(t.id);
  reafficherElement("categorie-document", "c1");
  vi.clearAllMocks();
});

describe("CategoriesManager : suppression avec annulation différée", () => {
  it("retire la ligne tout de suite, sans boîte de confirmation ni appel serveur, et annonce les documents touchés", () => {
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Banque")).not.toBeInTheDocument();
    expect(screen.getByText("Santé")).toBeInTheDocument();
    expect(supprimerCategorie).not.toHaveBeenCalled();
    expect(getToasts().find((t) => t.action)?.text).toBe("Catégorie « Banque » supprimée · 3 documents sans catégorie");
  });

  it("« Annuler » remet la ligne sans appel serveur", async () => {
    act(() => getToasts().find((t) => t.action)?.action?.onAction());
    expect(screen.getByText("Banque")).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10_000);
    });
    expect(supprimerCategorie).not.toHaveBeenCalled();
  });

  it("supprime la catégorie après le délai", async () => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(6100);
    });
    expect(supprimerCategorie).toHaveBeenCalledWith("c1");
  });
});

describe("CategoriesManager : renommer et fusionner", () => {
  beforeEach(() => {
    vi.useRealTimers();
    cleanup();
    reafficherElement("categorie-document", "c1");
  });

  it("fusionne vers une catégorie ajoutée après l'affichage de la ligne", async () => {
    vi.mocked(fusionnerCategories).mockResolvedValue({ ok: true, data: undefined });
    const seule = [{ id: "c1", nom: "Banque", nb: 1 }] as never;
    const { rerender } = render(<CategoriesManager categories={seule} />);
    rerender(<CategoriesManager categories={CATEGORIES} />);

    ouvrirMenu("Banque", "Fusionner");
    const bouton = screen.getByRole("button", { name: "Fusionner" });
    expect(bouton).toBeEnabled();
    await act(async () => fireEvent.click(bouton));
    expect(fusionnerCategories).toHaveBeenCalledWith("c1", "c2");
  });

  it("suit un renommage fait ailleurs", () => {
    const { rerender } = render(<CategoriesManager categories={CATEGORIES} />);
    rerender(<CategoriesManager categories={[{ id: "c1", nom: "Banques", nb: 3 }] as never} />);
    expect(screen.getByRole("link", { name: /Banques/ })).toHaveAttribute("href", "/documents?categorie=Banques");
  });

  it("après un renommage, le lien porte le nom nettoyé et reçoit le focus", async () => {
    vi.mocked(renommerCategorie).mockResolvedValue({ ok: true, data: undefined });
    render(<CategoriesManager categories={CATEGORIES} />);
    ouvrirMenu("Banque", "Modifier");
    fireEvent.change(screen.getByRole("textbox", { name: /Nouveau nom/ }), { target: { value: "  Mes comptes " } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Enregistrer" })));

    const lien = screen.getByRole("link", { name: /Mes comptes/ });
    expect(lien).toHaveAttribute("href", "/documents?categorie=Mes%20comptes");
    expect(lien).toHaveFocus();
  });
});
