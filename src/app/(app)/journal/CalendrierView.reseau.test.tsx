import { QueryClient, QueryClientProvider, onlineManager } from "@tanstack/react-query";
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/actions/vidage", () => ({ listerJoursEcrits: vi.fn() }));
vi.mock("@/components/BackLink", () => ({ BackLink: () => null }));
vi.mock("@/components/TransitionLink", () => ({
  TransitionLink: ({ href, children, ...reste }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...reste}>
      {children}
    </a>
  ),
}));

import { listerJoursEcrits } from "@/app/actions/vidage";
import { CalendrierView } from "./CalendrierView";

function monter() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CalendrierView aujourdhui="2026-11-12" />
    </QueryClientProvider>
  );
  return client;
}

afterEach(() => {
  cleanup();
  onlineManager.setOnline(true);
  vi.clearAllMocks();
});

describe("CalendrierView : réseau absent ou en échec", () => {
  it("hors ligne, ne fait pas passer le mois pour un mois jamais écrit", () => {
    onlineManager.setOnline(false);
    monter();
    expect(screen.getByRole("status")).toHaveTextContent("Pas de connexion");
    expect(screen.queryByRole("link", { name: /Écrire le soir/ })).toBeNull();
  });

  it("garde les soirs déjà affichés quand le rechargement échoue", async () => {
    vi.mocked(listerJoursEcrits).mockResolvedValueOnce({ ok: true, data: [{ jour: "2026-11-03", apercuUrl: null }] });
    const client = monter();
    expect(await screen.findByRole("link", { name: "Voir le soir du 3 novembre" })).toBeInTheDocument();
    vi.mocked(listerJoursEcrits).mockResolvedValue({ ok: false, error: "Panne." });
    await act(() => client.invalidateQueries());
    expect(await screen.findByText(/Pas à jour/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Voir le soir du 3 novembre" })).toBeInTheDocument();
  });
});
