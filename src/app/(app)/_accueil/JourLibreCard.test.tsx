import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { JourLibreCard } from "./JourLibreCard";

vi.mock("@/app/actions/jours-libres", () => ({
  getJoursLibresAutour: vi.fn(),
  poserJourLibre: vi.fn(),
  retirerJourLibre: vi.fn(),
}));

import { getJoursLibresAutour } from "@/app/actions/jours-libres";

function monter() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <JourLibreCard today="2026-12-18" />
    </QueryClientProvider>
  );
}

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe("JourLibreCard", () => {
  it("affiche un message avec « Réessayer » quand la lecture échoue, au lieu d'un squelette sans fin", async () => {
    vi.mocked(getJoursLibresAutour).mockRejectedValue(new Error("réseau"));
    monter();
    expect(await screen.findByRole("alert")).toHaveTextContent("Jours libres indisponibles pour le moment.");
    expect(screen.getByRole("button", { name: "Réessayer" })).toBeInTheDocument();
  });

  it("affiche les jetons restants une fois les jours lus", async () => {
    vi.mocked(getJoursLibresAutour).mockResolvedValue([]);
    monter();
    expect(await screen.findByRole("button", { name: /jetons/ })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
