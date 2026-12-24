import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NoteForm } from "./NoteForm";
import { ToastHost } from "@/components/toast/ToastHost";
import { makeNote } from "@/test/fixtures";
import type { NoteAvecRelations } from "@/app/actions/notes";

vi.mock("@/app/actions/notes", () => ({
  toggleNoteItem: vi.fn(),
  addNoteItem: vi.fn(),
  deleteNoteItem: vi.fn(),
  reorderNoteItems: vi.fn(),
  updateNote: vi.fn(),
  updateNoteItemLibelle: vi.fn(),
  createNote: vi.fn(),
  deleteNote: vi.fn(),
}));
vi.mock("@/lib/offline/queue", () => ({
  enqueueAction: vi.fn().mockResolvedValue(undefined),
  isNetworkError: (e: unknown) => e instanceof TypeError,
}));

import { addNoteItem, createNote, toggleNoteItem, updateNote, updateNoteItemLibelle } from "@/app/actions/notes";
import { enqueueAction } from "@/lib/offline/queue";

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(cleanup);

const texte = makeNote({ id: "note-t", type: "texte", titre: "Voyage", contenu: "Lisbonne" });
const checklist = makeNote({
  id: "note-c",
  titre: "Courses",
  items: [{ id: "i1", note_id: "note-c", libelle: "Pain", coche: false, position: 0, created_at: "", updated_at: "", termine_le: null }],
});

function rendre(note?: NoteAvecRelations, onDone?: () => void) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <NoteForm note={note} tags={[]} onDone={onDone} />
      <ToastHost />
    </QueryClientProvider>
  );
}

describe("NoteForm : saisie jamais perdue", () => {
  it("création : fermer sans enregistrer garde un brouillon, « Effacer » repart de zéro", async () => {
    const user = userEvent.setup();
    const { unmount } = rendre();
    await user.type(screen.getByLabelText("Titre"), "Idée");
    await user.type(screen.getByLabelText("Contenu"), "Un texte");
    unmount();

    rendre();
    expect(screen.getByLabelText("Titre")).toHaveValue("Idée");
    expect(screen.getByLabelText("Contenu")).toHaveValue("Un texte");
    await user.click(screen.getByRole("button", { name: "Effacer" }));
    expect(screen.getByLabelText("Titre")).toHaveValue("");
    expect(localStorage).toHaveLength(0);
  });

  it("édition : le brouillon revient, « Revenir à la note » rend la version enregistrée", async () => {
    const user = userEvent.setup();
    const { unmount } = rendre(texte);
    await user.type(screen.getByLabelText("Contenu"), " en mai");
    unmount();

    rendre(texte);
    expect(screen.getByLabelText("Contenu")).toHaveValue("Lisbonne en mai");
    await user.click(screen.getByRole("button", { name: "Revenir à la note" }));
    expect(screen.getByLabelText("Contenu")).toHaveValue("Lisbonne");
  });

  it("enregistrer oublie le brouillon", async () => {
    const user = userEvent.setup();
    vi.mocked(createNote).mockResolvedValue({ error: null });
    const onDone = vi.fn();
    rendre(undefined, onDone);
    await user.type(screen.getByLabelText("Titre"), "Idée");
    await user.type(screen.getByLabelText("Contenu"), "Un texte");
    await user.click(screen.getByRole("button", { name: "Ajouter" }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(localStorage).toHaveLength(0);
  });

  it("une panne du serveur s'affiche sous le formulaire, la saisie reste", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNote).mockRejectedValue(new Error("An unexpected response was received from the server."));
    rendre(texte);
    await user.type(screen.getByLabelText("Contenu"), "!");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("La note n'a pas pu être enregistrée. Réessaie.");
    expect(screen.getByLabelText("Contenu")).toHaveValue("Lisbonne!");
  });
});

describe("NoteForm : note modifiée ailleurs", () => {
  const conflit = { titre: "Voyage", contenu: "Porto", couleur: null };

  async function provoquer(user: ReturnType<typeof userEvent.setup>) {
    vi.mocked(updateNote).mockResolvedValueOnce({ error: "Cette note a été modifiée ailleurs.", conflit }).mockResolvedValue({ error: null });
    rendre(texte);
    await user.type(screen.getByLabelText("Contenu"), " en mai");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    expect(vi.mocked(updateNote).mock.calls[0][1].get("depart_contenu")).toBe("Lisbonne");
    expect(await screen.findByText("Porto")).toBeInTheDocument();
  }

  it("« Garder la mienne » renvoie ma saisie en partant de l'autre version", async () => {
    const user = userEvent.setup();
    await provoquer(user);
    await user.click(screen.getByRole("button", { name: "Garder la mienne" }));
    await waitFor(() => expect(updateNote).toHaveBeenCalledTimes(2));
    const envoi = vi.mocked(updateNote).mock.calls[1][1];
    expect(envoi.get("depart_contenu")).toBe("Porto");
    expect(envoi.get("contenu")).toBe("Lisbonne en mai");
  });

  it("« Prendre l'autre » remplace la saisie sans rien envoyer", async () => {
    const user = userEvent.setup();
    await provoquer(user);
    await user.click(screen.getByRole("button", { name: "Prendre l'autre" }));
    expect(screen.getByLabelText("Contenu")).toHaveValue("Porto");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(updateNote).toHaveBeenCalledTimes(1);
  });
});

describe("NoteForm : items d'une note existante", () => {
  it("feuille fermée champ actif (Retour) : le renommage part quand même, une seule fois", async () => {
    const user = userEvent.setup();
    const { unmount } = rendre(checklist);
    await user.type(screen.getByLabelText("Libellé de l'item « Pain »"), " complet");
    unmount();
    expect(updateNoteItemLibelle).toHaveBeenCalledExactlyOnceWith("i1", "Pain complet");
  });

  it("quitter le champ puis fermer n'envoie pas deux fois ; sans changement, rien ne part", async () => {
    const user = userEvent.setup();
    const { unmount } = rendre(checklist);
    await user.type(screen.getByLabelText("Libellé de l'item « Pain »"), "s{Enter}");
    unmount();
    expect(updateNoteItemLibelle).toHaveBeenCalledTimes(1);

    rendre(checklist).unmount();
    expect(updateNoteItemLibelle).toHaveBeenCalledTimes(1);
  });

  it("un libellé vidé reprend l'ancien", async () => {
    const user = userEvent.setup();
    rendre(checklist);
    const champ = screen.getByLabelText("Libellé de l'item « Pain »");
    await user.clear(champ);
    fireEvent.blur(champ);
    expect(champ).toHaveValue("Pain");
    expect(updateNoteItemLibelle).not.toHaveBeenCalled();
  });

  it("l'item tapé sans « Ajouter » part avec « Enregistrer »", async () => {
    const user = userEvent.setup();
    vi.mocked(updateNote).mockResolvedValue({ error: null });
    rendre(checklist);
    await user.type(screen.getByLabelText("Ajouter un item"), "Lait");
    await user.click(screen.getByRole("button", { name: "Enregistrer" }));
    await waitFor(() => expect(updateNote).toHaveBeenCalled());
    expect(vi.mocked(updateNote).mock.calls[0][1].get("nouvel_item")).toBe("Lait");
  });

  it("« Ajouter » vide le champ tout de suite ; un échec y remet la saisie", async () => {
    const user = userEvent.setup();
    let echouer: (erreur: Error) => void = () => {};
    vi.mocked(addNoteItem).mockReturnValue(new Promise((_, rejeter) => (echouer = rejeter)));
    rendre(checklist);
    const champ = screen.getByLabelText("Ajouter un item");
    await user.type(champ, "Lait{Enter}");
    expect(champ).toHaveValue("");
    echouer(new Error("boom"));
    await waitFor(() => expect(champ).toHaveValue("Lait"));
  });

  it("cocher hors ligne part dans la file, comme sur la tuile", async () => {
    const user = userEvent.setup();
    vi.mocked(toggleNoteItem).mockRejectedValue(new TypeError("Failed to fetch"));
    rendre(checklist);
    await user.click(screen.getByRole("button", { name: "Cocher « Pain »" }));
    await waitFor(() => expect(enqueueAction).toHaveBeenCalledWith("notes", "toggleNoteItem", ["i1", true]));
  });
});
