import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NoteForm } from "./NoteForm";
import { ToastHost } from "@/components/toast/ToastHost";
import { deleteNoteItem, type NoteAvecRelations } from "@/app/actions/notes";

afterEach(cleanup);

vi.mock("@/app/actions/notes", () => ({
  toggleNoteItem: vi.fn(),
  addNoteItem: vi.fn(),
  deleteNoteItem: vi.fn(),
  reorderNoteItems: vi.fn(),
  updateNote: vi.fn(),
  updateNoteItemLibelle: vi.fn(),
  createNote: vi.fn(),
  deleteNote: vi.fn(),
  toggleEpingle: vi.fn(),
}));

function rendreChecklist() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NoteForm
        tags={[]}
        initial={{ titre: "Courses", type: "checklist", contenu: "", items: ["Pain", "Lait"], tagIds: [], nouveauxTags: [] }}
      />
    </QueryClientProvider>,
  );
}

const itemsEnvoyes = (conteneur: HTMLElement) =>
  Array.from(conteneur.querySelectorAll<HTMLInputElement>('input[type="hidden"][name="item_libelle"]')).map((i) => i.value);

// Constat I1 de l'audit design du 2026-11-12 : un item tapé sans appuyer sur
// « Ajouter » disparaissait en silence à la création de la note.
describe("NoteForm : checklist en création", () => {
  it("envoie les items déjà ajoutés", () => {
    const { container } = rendreChecklist();
    expect(itemsEnvoyes(container)).toEqual(["Pain", "Lait"]);
  });

  it("envoie aussi l'item tapé mais pas encore ajouté", async () => {
    const user = userEvent.setup();
    const { container } = rendreChecklist();

    await user.type(screen.getByLabelText("Ajouter un item"), "Beurre");

    expect(itemsEnvoyes(container)).toEqual(["Pain", "Lait", "Beurre"]);
  });

  it("n'envoie rien en plus quand le champ est vide ou ne contient que des espaces", async () => {
    const user = userEvent.setup();
    const { container } = rendreChecklist();

    await user.type(screen.getByLabelText("Ajouter un item"), "   ");

    expect(itemsEnvoyes(container)).toEqual(["Pain", "Lait"]);
  });

  it("« Ajouter » reste désactivé tant que le champ est vide ou ne contient que des espaces", async () => {
    const user = userEvent.setup();
    rendreChecklist();
    const bouton = screen.getByRole("button", { name: "Ajouter l'item" });

    expect(bouton).toBeDisabled();
    await user.type(screen.getByLabelText("Ajouter un item"), "   ");
    expect(bouton).toBeDisabled();
    await user.type(screen.getByLabelText("Ajouter un item"), "Beurre");
    expect(bouton).toBeEnabled();
  });

  it("n'envoie pas l'item deux fois une fois ajouté avec « Ajouter »", async () => {
    const user = userEvent.setup();
    const { container } = rendreChecklist();

    await user.type(screen.getByLabelText("Ajouter un item"), "Beurre");
    await user.click(screen.getByRole("button", { name: "Ajouter l'item" }));

    expect(itemsEnvoyes(container)).toEqual(["Pain", "Lait", "Beurre"]);
  });
});

describe("NoteForm : suppression d'un item (note existante)", () => {
  const note = {
    id: "00000000-0000-4000-8000-000000000001",
    titre: "Courses",
    type: "checklist",
    contenu: "",
    couleur: null,
    epingle: false,
    tags: [],
    items: [
      { id: "i1", note_id: "n", libelle: "Pain", coche: false, position: 0, created_at: "", updated_at: "", termine_le: null },
    ],
  } as unknown as NoteAvecRelations;

  it("masque l'item, n'appelle le serveur qu'après le délai, « Annuler » le ramène sans appel", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      const client = new QueryClient();
      render(
        <QueryClientProvider client={client}>
          <NoteForm note={note} tags={[]} />
          <ToastHost />
        </QueryClientProvider>,
      );
      await user.click(screen.getByRole("button", { name: "Supprimer « Pain »" }));
      expect(screen.queryByLabelText("Libellé de l'item « Pain »")).toBeNull();
      expect(deleteNoteItem).not.toHaveBeenCalled();

      await user.click(await screen.findByRole("button", { name: "Annuler la suppression de « Pain »" }));
      expect(screen.getByLabelText("Libellé de l'item « Pain »")).toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(7000);
      expect(deleteNoteItem).not.toHaveBeenCalled();

      await user.click(screen.getByRole("button", { name: "Supprimer « Pain »" }));
      await vi.advanceTimersByTimeAsync(7000);
      expect(deleteNoteItem).toHaveBeenCalledWith("i1");
    } finally {
      vi.useRealTimers();
    }
  });
});
