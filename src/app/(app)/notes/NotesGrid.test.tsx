import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { NotesGrid } from "./NotesGrid";
import { ToastHost } from "@/components/toast/ToastHost";
import { reafficherElement } from "@/lib/actions/elementsMasques";
import { queryKeys } from "@/lib/query/keys";
import { makeNote } from "@/test/fixtures";
import type { NoteAvecRelations } from "@/app/actions/notes";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/app/actions/notes", () => ({
  getNotesAvecRelations: vi.fn(),
  toggleEpingle: vi.fn(),
  toggleNoteItem: vi.fn(),
  deleteNote: vi.fn(),
  noteVersTache: vi.fn(),
  noteItemVersTache: vi.fn(),
  addNoteItem: vi.fn(),
  deleteNoteItem: vi.fn(),
  reorderNoteItems: vi.fn(),
  updateNote: vi.fn(),
  updateNoteItemLibelle: vi.fn(),
  createNote: vi.fn(),
}));
vi.mock("@/app/actions/notes-assistant", () => ({ proposerPourNote: vi.fn(), appliquerPropositionNote: vi.fn() }));
vi.mock("@/app/actions/taches", () => ({ getTags: vi.fn().mockResolvedValue([]), supprimerTaches: vi.fn() }));
vi.mock("@/lib/offline/queue", () => ({
  enqueueAction: vi.fn().mockResolvedValue(undefined),
  isNetworkError: (e: unknown) => e instanceof TypeError,
}));

import { deleteNote, getNotesAvecRelations, toggleNoteItem } from "@/app/actions/notes";
import { enqueueAction } from "@/lib/offline/queue";

const note = (id: string, titre: string) => makeNote({ id, titre, type: "texte", contenu: `Contenu ${titre}` });
const a = note("a", "Alpha");
const b = note("b", "Bravo");

let client: QueryClient;

function rendre(notes?: NoteAvecRelations[]) {
  client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } } });
  if (notes) client.setQueryData(queryKeys.notes, notes);
  return render(
    <QueryClientProvider client={client}>
      <NotesGrid />
      <ToastHost />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.clearAllMocks();
  vi.mocked(getNotesAvecRelations).mockResolvedValue([a, b]);
});
afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  for (const id of ["a", "b"]) reafficherElement("note", id);
});

describe("NotesGrid : feuille ouverte", () => {
  it("survit au changement de colonne de sa tuile, texte en cours de frappe compris", async () => {
    const user = userEvent.setup();
    rendre([a, b]);
    await user.click(screen.getByRole("button", { name: "Ouvrir la note Bravo" }));
    await user.click(await screen.findByRole("button", { name: "Modifier" }));
    await user.type(await screen.findByLabelText("Contenu"), " suite");

    // Alpha disparaît (suppression arrivée à son terme) : Bravo passe dans la première colonne.
    act(() => client.setQueryData(queryKeys.notes, [b]));
    expect(screen.getByLabelText("Contenu")).toHaveValue("Contenu Bravo suite");

    // Même effacée ailleurs, la note reste ouverte : le texte n'est pas perdu.
    act(() => client.setQueryData(queryKeys.notes, []));
    expect(screen.getByLabelText("Contenu")).toHaveValue("Contenu Bravo suite");
  });

  it("« Modifier » garde le focus dans la feuille", async () => {
    const user = userEvent.setup();
    rendre([a]);
    await user.click(screen.getByRole("button", { name: "Ouvrir la note Alpha" }));
    await user.click(await screen.findByRole("button", { name: "Modifier" }));
    await screen.findByLabelText("Contenu");
    expect(screen.getByRole("dialog")).toContainElement(document.activeElement as HTMLElement);
  });

  it("Échap ferme l'assistant seul, puis la note", async () => {
    const user = userEvent.setup();
    rendre([a]);
    await user.click(screen.getByRole("button", { name: "Ouvrir la note Alpha" }));
    await user.click(await screen.findByRole("button", { name: "Assistant IA" }));
    await screen.findByRole("dialog", { name: "Assistant IA" });

    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Assistant IA" })).toBeNull());
    expect(screen.getByRole("dialog", { name: "Alpha" })).toBeInTheDocument();
  });

  it("Retour ferme l'assistant seul", async () => {
    const user = userEvent.setup();
    rendre([a]);
    await user.click(screen.getByRole("button", { name: "Ouvrir la note Alpha" }));
    await user.click(await screen.findByRole("button", { name: "Assistant IA" }));
    await screen.findByRole("dialog", { name: "Assistant IA" });

    act(() => window.history.back());
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Assistant IA" })).toBeNull());
    expect(screen.getByRole("dialog", { name: "Alpha" })).toBeInTheDocument();
  });
});

describe("NotesGrid : états", () => {
  it("relecture ratée : les notes restent, avec « Réessayer »", async () => {
    rendre([a]);
    vi.mocked(getNotesAvecRelations).mockRejectedValue(new Error("ko"));
    await act(() => client.invalidateQueries({ queryKey: queryKeys.notes }));
    expect(await screen.findByText(/Actualisation impossible/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ouvrir la note Alpha" })).toBeInTheDocument();
  });

  it("hors ligne sans données : n'affirme pas qu'il n'y a aucune note", async () => {
    onlineManager.setOnline(false);
    rendre();
    expect(await screen.findByText(/Pas de connexion/)).toBeInTheDocument();
    expect(screen.queryByText(/Aucune note/)).toBeNull();
  });
});

describe("NotesGrid : suppression", () => {
  async function supprimerAlpha(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole("button", { name: "Ouvrir la note Alpha" }));
    await user.click(await screen.findByRole("button", { name: "Supprimer" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Ouvrir la note Alpha" })).toBeNull());
  }

  it("dernière note : l'état vide s'affiche tout de suite, « Annuler » la ramène", async () => {
    const user = userEvent.setup();
    rendre([a]);
    await supprimerAlpha(user);
    expect(screen.getByText(/Aucune note pour l'instant/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Annuler la suppression de la note « Alpha »" }));
    expect(await screen.findByRole("button", { name: "Ouvrir la note Alpha" })).toBeInTheDocument();
    expect(deleteNote).not.toHaveBeenCalled();
  });

  it("reste cachée quand l'écran est quitté puis rouvert pendant le délai", async () => {
    const user = userEvent.setup();
    const { unmount } = rendre([a, b]);
    await supprimerAlpha(user);
    unmount();
    rendre([a, b]);
    expect(screen.queryByRole("button", { name: "Ouvrir la note Alpha" })).toBeNull();
    expect(screen.getByRole("button", { name: "Ouvrir la note Bravo" })).toBeInTheDocument();
  });

  it("réseau coupé à l'échéance : part en file, sans relire l'ancien état", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      vi.mocked(deleteNote).mockRejectedValue(new TypeError("Failed to fetch"));
      rendre([a, b]);
      await supprimerAlpha(user);
      await act(() => vi.advanceTimersByTimeAsync(7000));
      expect(enqueueAction).toHaveBeenCalledWith("notes", "deleteNote", ["a"]);
      expect(getNotesAvecRelations).not.toHaveBeenCalled();
      expect(client.getQueryData<NoteAvecRelations[]>(queryKeys.notes)!.map((n) => n.id)).toEqual(["b"]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("NotesGrid : coches rapprochées", () => {
  const item = (id: string, libelle: string, position: number) => ({
    id, libelle, position, note_id: "c", coche: false, created_at: "", updated_at: "", termine_le: null,
  });
  const liste = makeNote({ id: "c", titre: "Courses", items: [item("i1", "Pain", 0), item("i2", "Lait", 1)] });

  it("la fin de la première ne relit pas tant que la seconde est en vol", async () => {
    const user = userEvent.setup();
    const fins: (() => void)[] = [];
    vi.mocked(toggleNoteItem).mockImplementation(() => new Promise<void>((ok) => void fins.push(ok)));
    rendre([liste]);
    await user.click(screen.getByRole("button", { name: "Cocher « Pain »" }));
    await user.click(screen.getByRole("button", { name: "Cocher « Lait »" }));
    await waitFor(() => expect(fins).toHaveLength(2));

    await act(async () => fins[0]());
    expect(getNotesAvecRelations).not.toHaveBeenCalled();
    await act(async () => fins[1]());
    await waitFor(() => expect(getNotesAvecRelations).toHaveBeenCalledTimes(1));
  });
});
