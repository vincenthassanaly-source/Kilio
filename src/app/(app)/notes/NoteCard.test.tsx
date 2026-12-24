import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { NoteCard } from "./NoteCard";
import { NoteFeuille } from "./NoteFeuille";
import { queryKeys } from "@/lib/query/keys";
import { makeNote } from "@/test/fixtures";
import type { NoteAvecRelations } from "@/app/actions/notes";

afterEach(cleanup);

vi.mock("@/app/actions/notes", () => ({
  toggleEpingle: vi.fn(),
  toggleNoteItem: vi.fn(),
  deleteNote: vi.fn(),
  noteVersTache: vi.fn(),
  noteItemVersTache: vi.fn(),
}));
vi.mock("@/lib/offline/queue", () => ({
  enqueueAction: vi.fn().mockResolvedValue(undefined),
  isNetworkError: (e: unknown) => e instanceof TypeError,
}));
vi.mock("@/app/actions/taches", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/actions/taches")>()),
  supprimerTaches: vi.fn(),
}));
vi.mock("@/components/toast/toast-store", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/toast/toast-store")>()),
  showActionToast: vi.fn(),
}));

import { noteVersTache, toggleEpingle, toggleNoteItem } from "@/app/actions/notes";
import { enqueueAction } from "@/lib/offline/queue";
import { supprimerTaches } from "@/app/actions/taches";
import { showActionToast } from "@/components/toast/toast-store";

// Tuile et feuille, reliées comme dans NotesGrid.
function TuileEtFeuille({ note }: { note: NoteAvecRelations }) {
  const [ouverte, setOuverte] = useState<NoteAvecRelations | null>(null);
  return (
    <>
      <NoteCard note={note} onOuvrir={setOuverte} />
      <NoteFeuille ouverte={ouverte} notes={undefined} tags={[]} onFermer={() => setOuverte(null)} />
    </>
  );
}

function renderWithClient(client: QueryClient, note: NoteAvecRelations) {
  return render(
    <QueryClientProvider client={client}>
      <TuileEtFeuille note={note} />
    </QueryClientProvider>
  );
}

// CLICK-PATH-603 : le rollback d'une mutation optimiste ne doit toucher que
// le champ qu'elle a elle-même modifié, pas tout le tableau `queryKeys.notes`
// — sinon il écrase une mutation sœur indépendante déjà appliquée au cache
// entre-temps (ex. un item coché sur une autre note pendant qu'une épingle
// échoue sur celle-ci).
describe("NoteCard - rollback scopé des mutations optimistes (CLICK-PATH-603)", () => {
  it("pinMutation : un rollback sur l'épingle ne réécrase pas un item déjà coché ailleurs dans le cache", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const noteA = makeNote({ id: "note-a", epingle: false });
    const noteB = makeNote({
      id: "note-b",
      items: [{ id: "item-b1", note_id: "note-b", libelle: "Lait", coche: false, position: 0, created_at: "", updated_at: "", termine_le: null }],
    });
    client.setQueryData(queryKeys.notes, [noteA, noteB]);

    vi.mocked(toggleEpingle).mockRejectedValue(new Error("boom"));

    renderWithClient(client, noteA);

    await user.click(screen.getByRole("button", { name: /Épingler la note/ }));

    // Pendant que la mutation d'épingle de note-a est en vol, une mutation
    // indépendante sur note-b (coche d'un item) écrit dans le même cache.
    client.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
      old?.map((n) => (n.id === "note-b" ? { ...n, items: n.items.map((i) => ({ ...i, coche: true })) } : n))
    );

    await waitFor(() => {
      const notes = client.getQueryData<NoteAvecRelations[]>(queryKeys.notes)!;
      expect(notes.find((n) => n.id === "note-a")!.epingle).toBe(false);
    });

    const notes = client.getQueryData<NoteAvecRelations[]>(queryKeys.notes)!;
    expect(notes.find((n) => n.id === "note-b")!.items[0].coche).toBe(true);
  });

  it("itemMutation : un rollback sur un item ne réécrase pas une épingle déjà changée ailleurs dans le cache", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const noteA = makeNote({
      id: "note-a",
      items: [{ id: "item-a1", note_id: "note-a", libelle: "Pain", coche: false, position: 0, created_at: "", updated_at: "", termine_le: null }],
    });
    const noteB = makeNote({ id: "note-b", epingle: false });
    client.setQueryData(queryKeys.notes, [noteA, noteB]);

    vi.mocked(toggleNoteItem).mockRejectedValue(new Error("boom"));

    renderWithClient(client, noteA);

    await user.click(screen.getByRole("button", { name: "Cocher « Pain »" }));

    // Mutation indépendante concurrente sur note-b pendant que l'item de
    // note-a échoue et doit être annulé.
    client.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
      old?.map((n) => (n.id === "note-b" ? { ...n, epingle: true } : n))
    );

    await waitFor(() => {
      const notes = client.getQueryData<NoteAvecRelations[]>(queryKeys.notes)!;
      expect(notes.find((n) => n.id === "note-a")!.items[0].coche).toBe(false);
    });

    const notes = client.getQueryData<NoteAvecRelations[]>(queryKeys.notes)!;
    expect(notes.find((n) => n.id === "note-b")!.epingle).toBe(true);
  });

  it("épingle hors ligne : mise en file Dexie, bouton jamais bloqué, cache optimiste conservé", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const note = makeNote({ id: "note-o", epingle: false });
    client.setQueryData(queryKeys.notes, [note]);
    vi.mocked(toggleEpingle).mockRejectedValue(new TypeError("Failed to fetch"));
    renderWithClient(client, note);

    await user.click(screen.getByRole("button", { name: /Épingler la note/ }));

    await waitFor(() => expect(enqueueAction).toHaveBeenCalledWith("notes", "toggleEpingle", ["note-o", true]));
    expect(client.getQueryData<NoteAvecRelations[]>(queryKeys.notes)![0].epingle).toBe(true);
    // Relire le serveur maintenant rendrait l'épingle à son ancien état jusqu'au rejeu.
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(client.getQueryState(queryKeys.notes)!.isInvalidated).toBe(false);
  });

  it("épingle : une erreur serveur (non réseau) n'est pas mise en file", async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    const note = makeNote({ id: "note-e", epingle: false });
    client.setQueryData(queryKeys.notes, [note]);
    vi.mocked(toggleEpingle).mockRejectedValue(new Error("boom"));
    vi.mocked(enqueueAction).mockClear();
    renderWithClient(client, note);

    await user.click(screen.getByRole("button", { name: /Épingler la note/ }));

    await waitFor(() => expect(client.getQueryData<NoteAvecRelations[]>(queryKeys.notes)![0].epingle).toBe(false));
    expect(enqueueAction).not.toHaveBeenCalled();
  });

  it("épingle : libellé fixe et état annoncé par aria-pressed", () => {
    const client = new QueryClient();
    renderWithClient(client, makeNote({ id: "note-p", epingle: true }));
    expect(screen.getByRole("button", { name: /Épingler la note/ })).toHaveAttribute("aria-pressed", "true");
  });

  it("« Ajouter une tâche depuis cette note » : le toast « Annuler » supprime la tâche créée, pas la note", async () => {
    const user = userEvent.setup();
    const client = new QueryClient();
    vi.mocked(noteVersTache).mockResolvedValue({ ok: true, data: { id: "tache-1" } });
    vi.mocked(supprimerTaches).mockResolvedValue({ ok: true, data: undefined });
    renderWithClient(client, makeNote({ id: "note-t", titre: "Dentiste" }));

    await user.click(screen.getByRole("button", { name: "Ouvrir la note Dentiste" }));
    await user.click(await screen.findByRole("button", { name: "Ajouter une tâche depuis cette note" }));

    await waitFor(() => expect(showActionToast).toHaveBeenCalledWith("Tâche créée", expect.objectContaining({ ariaLabel: "Annuler : tâche créée" })));
    const options = vi.mocked(showActionToast).mock.calls[0][1];
    options.onAction();

    await waitFor(() => expect(supprimerTaches).toHaveBeenCalledWith(["tache-1"]));
  });

  it("checklist sans titre : annoncée « Liste sans titre », le libellé ouvre la lecture", async () => {
    const client = new QueryClient();
    const user = userEvent.setup();
    const item = { note_id: "note-s", created_at: "", updated_at: "", termine_le: null };
    renderWithClient(
      client,
      makeNote({
        id: "note-s",
        titre: "",
        type: "checklist",
        items: [{ ...item, id: "i1", libelle: "Pain", coche: false, position: 0 }],
      })
    );
    expect(screen.getByRole("button", { name: "Ouvrir la note Liste sans titre" })).toBeInTheDocument();
    await user.click(screen.getByText("Pain"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
  });

  it("checklist : barre de progression annoncée, gestion dans la feuille de lecture", async () => {
    const user = userEvent.setup();
    const client = new QueryClient();
    const item = { note_id: "note-c", created_at: "", updated_at: "", termine_le: null };
    renderWithClient(
      client,
      makeNote({
        id: "note-c",
        titre: "Courses",
        type: "checklist",
        items: [
          { ...item, id: "i1", libelle: "Pain", coche: true, position: 0 },
          { ...item, id: "i2", libelle: "Lait", coche: false, position: 1 },
        ],
      })
    );
    const barre = screen.getByRole("progressbar");
    expect(barre).toHaveAttribute("aria-valuenow", "1");
    expect(barre).toHaveAttribute("aria-valuetext", "1 sur 2");
    expect(screen.getByRole("button", { name: "Décocher « Pain »" })).toBeInTheDocument();
    // La tuile n'expose plus Modifier / Supprimer : ils sont dans la feuille.
    expect(screen.queryByRole("button", { name: "Supprimer" })).toBeNull();
    await user.click(screen.getByRole("button", { name: "Ouvrir la note Courses" }));
    const feuille = await screen.findByRole("dialog");
    expect(within(feuille).getByRole("button", { name: "Modifier" })).toBeInTheDocument();
    expect(within(feuille).getByRole("button", { name: "Supprimer" })).toBeInTheDocument();
  });
});
