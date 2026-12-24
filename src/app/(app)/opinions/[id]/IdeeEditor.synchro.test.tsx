import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { IdeeAvecVersions } from "@/app/actions/opinions";

vi.mock("@/hooks/useViewTransitionNavigate", () => ({ useViewTransitionNavigate: () => vi.fn() }));
vi.mock("@/app/actions/opinions", () => ({ changerStatutIdee: vi.fn(), modifierIdee: vi.fn(), supprimerIdee: vi.fn() }));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));

import { changerStatutIdee, modifierIdee } from "@/app/actions/opinions";
import { oublierBrouillonIdee } from "@/lib/opinions/brouillon";
import { IdeeEditor } from "./IdeeEditor";

const idee = (arguments_pour: string) =>
  ({
    id: "idee-1", statut: "brouillon", created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z",
    position: "Une position", theme: null, conviction: "moyenne", arguments_pour, arguments_contre: "", source: "",
    scores: { economique: null, societal: null, autorite: null, ecologie: null, identite: null }, versions: [], origine: null,
  }) as unknown as IdeeAvecVersions;

const client = new QueryClient();
const ui = (i: IdeeAvecVersions) => (
  <QueryClientProvider client={client}>
    <IdeeEditor idee={i} />
  </QueryClientProvider>
);

beforeEach(() => oublierBrouillonIdee("idee-1"));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

it("reprend la version du serveur arrivée après la copie en cache", () => {
  const { rerender } = render(ui(idee("ancien")));
  rerender(ui(idee("enrichi depuis le chat")));
  expect(screen.getByLabelText("Pour")).toHaveValue("enrichi depuis le chat");
  expect(screen.getByRole("button", { name: "Enregistré" })).toBeDisabled();
});

it("ne touche pas à une saisie en cours", () => {
  const { rerender } = render(ui(idee("ancien")));
  fireEvent.change(screen.getByLabelText("Pour"), { target: { value: "ma saisie" } });
  rerender(ui(idee("enrichi depuis le chat")));
  expect(screen.getByLabelText("Pour")).toHaveValue("ma saisie");
});

it("prend quand même les autres champs retouchés ailleurs", () => {
  const { rerender } = render(ui(idee("ancien")));
  fireEvent.change(screen.getByLabelText("Pour"), { target: { value: "ma saisie" } });
  rerender(ui({ ...idee("ancien"), arguments_contre: "ajouté depuis le chat" }));
  expect(screen.getByLabelText("Pour")).toHaveValue("ma saisie");
  expect(screen.getByLabelText("Contre")).toHaveValue("ajouté depuis le chat");
});

it("reprend la saisie laissée en quittant l'écran, et permet de l'abandonner", () => {
  const { unmount } = render(ui(idee("ancien")));
  fireEvent.change(screen.getByLabelText("Pour"), { target: { value: "ma saisie" } });
  unmount();
  render(ui(idee("ancien")));
  expect(screen.getByLabelText("Pour")).toHaveValue("ma saisie");
  expect(screen.getByText("Tes modifications non enregistrées ont été reprises.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Les abandonner" }));
  expect(screen.getByLabelText("Pour")).toHaveValue("ancien");
  expect(screen.queryByText(/ont été reprises/)).toBeNull();
});

it("idée validée sans thème remise en brouillon : le statut part avant les champs", async () => {
  const ordre: string[] = [];
  vi.mocked(changerStatutIdee).mockImplementation(async () => (ordre.push("statut"), { ok: true, data: undefined }));
  vi.mocked(modifierIdee).mockImplementation(async () => (ordre.push("champs"), { ok: true, data: undefined }));
  render(ui({ ...idee("ancien"), statut: "validee", theme: "economie" }));
  fireEvent.change(screen.getByLabelText("Thème"), { target: { value: "" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Remettre en brouillon" })));
  expect(ordre).toEqual(["statut", "champs"]);
});

it("l'échec de l'enregistrement déclenché par « Rejeter » s'affiche dans la section Statut", async () => {
  vi.mocked(changerStatutIdee).mockResolvedValue({ ok: true, data: undefined });
  vi.mocked(modifierIdee).mockResolvedValue({ ok: false, error: "Refusé." });
  render(ui(idee("ancien")));
  fireEvent.change(screen.getByLabelText("Pour"), { target: { value: "ma saisie" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Rejeter" })));
  expect(screen.getByRole("alert").closest("section")).toHaveTextContent("Statut");
  expect(screen.getByLabelText("Pour")).toHaveValue("ma saisie");
});
