import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, expect, it, vi } from "vitest";
import type { IdeeAvecVersions } from "@/app/actions/opinions";

vi.mock("@/hooks/useViewTransitionNavigate", () => ({ useViewTransitionNavigate: () => vi.fn() }));
vi.mock("@/app/actions/opinions", () => ({ changerStatutIdee: vi.fn(), modifierIdee: vi.fn(), supprimerIdee: vi.fn() }));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));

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

afterEach(cleanup);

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
