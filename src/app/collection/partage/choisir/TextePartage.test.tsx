import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { lienTextePartage } from "@/lib/partage/capture";

const routeur = vi.hoisted(() => ({ replace: vi.fn(), push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => routeur }));
vi.mock("@/lib/captures/locales", () => ({ capturer: vi.fn() }));
vi.mock("@/app/(app)/taches/AddTaskForm", () => ({
  AddTaskForm: ({ initial }: { initial: { titre: string; notes: string } }) => <pre>{`tâche|${initial.titre}|${initial.notes}`}</pre>,
}));

import { capturer } from "@/lib/captures/locales";
import { TextePartage } from "./TextePartage";

const ID = "00000000-0000-4000-8000-000000000001";
const partager = (texte: string) => window.history.replaceState(null, "", texte ? `#${lienTextePartage(texte)}` : "#");
const choixTache = { listes: [], tags: [], texte: { titre: "Titre", notes: "https://exemple.fr" } };

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it("« À classer » est le premier bouton ; touché deux fois, une seule capture, puis l'accueil", async () => {
  partager("Une idée\nhttps://exemple.fr");
  let garder!: (ok: boolean) => void;
  vi.mocked(capturer).mockReturnValue(new Promise((r) => (garder = r)));
  render(<TextePartage id={ID} choixTache={choixTache} />);
  const boutons = screen.getAllByRole("button");
  expect(boutons[0]).toHaveTextContent("À classer");
  expect(boutons[1]).toHaveTextContent("Ajouter une tâche");
  await userEvent.dblClick(boutons[0]);
  expect(capturer).toHaveBeenCalledTimes(1);
  expect(capturer).toHaveBeenCalledWith(null, "Une idée\nhttps://exemple.fr", ID);
  expect(routeur.replace).not.toHaveBeenCalled();
  garder(true);
  await waitFor(() => expect(routeur.replace).toHaveBeenCalledWith("/"));
});

it("impossible à garder : message, et un nouvel essai reste possible avec le même id", async () => {
  partager("Une idée");
  vi.mocked(capturer).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(<TextePartage id={ID} />);
  await userEvent.click(screen.getByRole("button", { name: /À classer/ }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Impossible de garder");
  await userEvent.click(screen.getByRole("button", { name: /À classer/ }));
  await waitFor(() => expect(routeur.replace).toHaveBeenCalled());
  expect(vi.mocked(capturer).mock.calls.map((c) => c[2])).toEqual([ID, ID]);
});

it("tâche : un texte plus long que le titre reste entier dans les notes", async () => {
  const long = "mot ".repeat(80).trim();
  partager(long);
  render(<TextePartage id={ID} choixTache={choixTache} />);
  await userEvent.click(screen.getByRole("button", { name: /Ajouter une tâche/ }));
  expect(await screen.findByText(`tâche|Titre|${long}`)).toBeInTheDocument();
});

it("adresse sans texte : le dit", () => {
  partager("");
  render(<TextePartage id={ID} />);
  expect(screen.getByText(/^Rien reçu/)).toBeInTheDocument();
});
